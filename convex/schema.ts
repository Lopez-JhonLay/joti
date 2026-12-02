import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { companyFields, projectFields } from './lib/organization_validators';
import { entryFields } from './lib/entry_validators';

export default defineSchema({
  // Auth v2 keeps credentials/sessions in its isolated component. The app owns
  // user profiles and private domain records.
  users: defineTable({
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    createdAt: v.optional(v.number()),
  }),
  companies: defineTable({
    ...companyFields,
    userId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_user', ['userId']),
  projects: defineTable({
    ...projectFields,
    userId: v.id('users'),
    isGeneral: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_company', ['companyId'])
    .index('by_user_company_status', ['userId', 'companyId', 'status'])
    .index('by_company_general', ['companyId', 'isGeneral']),
  entries: defineTable({
    ...entryFields,
    searchText: v.optional(v.string()),
    countedCompleted: v.optional(v.boolean()),
    purgeRequested: v.optional(v.boolean()),
    userId: v.id('users'),
    revision: v.number(),
    creationKey: v.optional(v.string()),
    lastWriteId: v.optional(v.string()),
    deletedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    // Unfiltered dependency indexes include drafts, Trash and corrupt ownership.
    .index('by_company', ['companyId'])
    .index('by_project', ['projectId'])
    .index('by_deleted', ['deletedAt'])
    .index('by_user_creation_key', ['userId', 'creationKey'])
    .index('by_user_deleted_date', ['userId', 'deletedAt', 'date'])
    .index('by_user_deleted_updated', ['userId', 'deletedAt', 'updatedAt'])
    .index('by_user_deleted_status_date', [
      'userId',
      'deletedAt',
      'status',
      'date',
    ])
    .index('by_user_deleted_status_updated', [
      'userId',
      'deletedAt',
      'status',
      'updatedAt',
    ])
    .index('by_user_company_deleted_date', [
      'userId',
      'companyId',
      'deletedAt',
      'date',
    ])
    .index('by_user_project_deleted_date', [
      'userId',
      'projectId',
      'deletedAt',
      'date',
    ])
    .searchIndex('search_content', {
      searchField: 'searchText',
      filterFields: ['userId', 'deletedAt', 'companyId', 'projectId', 'status'],
    }),
  journalCounts: defineTable({
    userId: v.id('users'),
    completed: v.number(),
  }).index('by_user', ['userId']),
  attachments: defineTable({
    userId: v.id('users'),
    entryId: v.id('entries'),
    storageId: v.id('_storage'),
    fileName: v.string(),
    mimeType: v.string(),
    fileSize: v.number(),
    uploadKey: v.string(),
    createdAt: v.number(),
  })
    .index('by_entry', ['entryId'])
    .index('by_storage', ['storageId'])
    .index('by_user_key', ['userId', 'uploadKey']),
});
