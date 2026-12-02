import { paginationOptsValidator } from 'convex/server';
import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from './_generated/server';
import type { Id } from './_generated/dataModel';
import { requireOwnedRecord, requireUserId } from './lib/auth';
import { nextEntryRevision, requireOwnedEntry } from './lib/entries';
import { countCompleted } from './lib/journal_counts';

export const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const entryArgs = { entryId: v.id('entries'), expectedRevision: v.number() };

export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const userId = await requireUserId(ctx);
    return ctx.db
      .query('entries')
      .withIndex('by_user_deleted_date', (q) =>
        q.eq('userId', userId).gt('deletedAt', undefined),
      )
      .order('desc')
      .paginate(paginationOpts);
  },
});

export const move = mutation({
  args: entryArgs,
  handler: async (ctx, { entryId, expectedRevision }) => {
    const entry = await requireOwnedEntry(ctx, entryId);
    if (entry.deletedAt !== undefined) return;
    const revision = nextEntryRevision(entry, expectedRevision);
    if (entry.countedCompleted) {
      const count = await ctx.db
        .query('journalCounts')
        .withIndex('by_user', (q) => q.eq('userId', entry.userId))
        .unique();
      if (count)
        await ctx.db.patch('journalCounts', count._id, {
          completed: Math.max(0, count.completed - 1),
        });
    }
    await ctx.db.patch('entries', entryId, {
      deletedAt: Date.now(),
      updatedAt: Date.now(),
      revision,
      countedCompleted: false,
    });
  },
});

export const restore = mutation({
  args: entryArgs,
  handler: async (ctx, { entryId, expectedRevision }) => {
    // This also validates that the original company/project still belong to the user.
    const entry = await requireOwnedEntry(ctx, entryId);
    if (entry.deletedAt === undefined) return;
    if (entry.purgeRequested || entry.deletedAt + RETENTION_MS <= Date.now())
      throw new ConvexError({
        code: 'EXPIRED',
        message: 'This entry can no longer be restored.',
      });
    const revision = nextEntryRevision(entry, expectedRevision);
    await ctx.db.patch('entries', entryId, {
      deletedAt: undefined,
      updatedAt: Date.now(),
      revision,
    });
    await countCompleted(ctx, (await ctx.db.get('entries', entryId))!);
  },
});

async function purgeEntry(ctx: MutationCtx, entryId: Id<'entries'>) {
  const attachments = await ctx.db
    .query('attachments')
    .withIndex('by_entry', (q) => q.eq('entryId', entryId))
    .take(50);
  for (const attachment of attachments) {
    await ctx.storage.delete(attachment.storageId);
    await ctx.db.delete('attachments', attachment._id);
  }
  if (attachments.length === 50) {
    await ctx.scheduler.runAfter(0, internal.trash.purge, { entryId });
  } else {
    await ctx.db.delete('entries', entryId);
  }
}

export const remove = mutation({
  args: entryArgs,
  handler: async (ctx, { entryId, expectedRevision }) => {
    await requireUserId(ctx);
    const record = await ctx.db.get('entries', entryId);
    if (!record) return; // A lost successful response can safely retry.
    const entry = await requireOwnedRecord(ctx, record);
    if (entry.deletedAt === undefined)
      throw new ConvexError('Move this entry to Trash first.');
    if (!entry.purgeRequested) {
      const revision = nextEntryRevision(entry, expectedRevision);
      await ctx.db.patch('entries', entryId, {
        purgeRequested: true,
        revision,
      });
    }
    await purgeEntry(ctx, entryId);
  },
});

export const purge = internalMutation({
  args: { entryId: v.id('entries') },
  handler: async (ctx, { entryId }) => {
    const entry = await ctx.db.get('entries', entryId);
    if (!entry || entry.deletedAt === undefined) return;
    if (!entry.purgeRequested && entry.deletedAt + RETENTION_MS > Date.now())
      return;
    await ctx.db.patch('entries', entryId, { purgeRequested: true });
    await purgeEntry(ctx, entryId);
  },
});

export const cleanup = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db
      .query('entries')
      .withIndex('by_deleted', (q) =>
        q
          .gt('deletedAt', undefined)
          .lte('deletedAt', Date.now() - RETENTION_MS),
      )
      .paginate({ cursor, numItems: 50 });
    for (const entry of page.page)
      await ctx.scheduler.runAfter(0, internal.trash.purge, {
        entryId: entry._id,
      });
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.trash.cleanup, {
        cursor: page.continueCursor,
      });
  },
});
