import { paginationOptsValidator } from 'convex/server';
import { ConvexError, v } from 'convex/values';
import { query, internalMutation } from './_generated/server';
import type { QueryCtx } from './_generated/server';
import type { Doc } from './_generated/dataModel';
import { internal } from './_generated/api';
import { requireUserId } from './lib/auth';
import {
  requireOwnedCompany,
  requireOwnedProject,
  requireCompanyProject,
} from './lib/organization';
import { entryStatus, impactCategory } from './lib/entry_validators';
import { countCompleted } from './lib/journal_counts';
import { isCalendarDate } from '../lib/company-validation';

async function decorate(ctx: QueryCtx, entry: Doc<'entries'>) {
  const { company, project } = await requireCompanyProject(
    ctx,
    entry.companyId,
    entry.projectId,
  );
  return { ...entry, companyName: company.name, projectName: project.name };
}

export const list = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    companyId: v.optional(v.id('companies')),
    projectId: v.optional(v.id('projects')),
    from: v.optional(v.string()),
    to: v.optional(v.string()),
    category: v.optional(impactCategory),
    status: v.optional(entryStatus),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    if (args.companyId) await requireOwnedCompany(ctx, args.companyId);
    if (args.projectId) {
      const project = await requireOwnedProject(ctx, args.projectId);
      if (args.companyId && project.companyId !== args.companyId)
        throw new ConvexError('Choose a project in the selected company.');
    }
    if (
      (args.from && !isCalendarDate(args.from)) ||
      (args.to && !isCalendarDate(args.to)) ||
      (args.from && args.to && args.from > args.to) ||
      (args.search?.length ?? 0) > 200
    )
      throw new ConvexError('Check the search text and date range.');
    const search = args.search?.trim();
    const source = search
      ? ctx.db.query('entries').withSearchIndex('search_content', (q) => {
          let s = q
            .search('searchText', search)
            .eq('userId', userId)
            .eq('deletedAt', undefined);
          if (args.companyId) s = s.eq('companyId', args.companyId);
          if (args.projectId) s = s.eq('projectId', args.projectId);
          if (args.status) s = s.eq('status', args.status);
          return s;
        })
      : args.projectId
        ? ctx.db
            .query('entries')
            .withIndex('by_user_project_deleted_date', (q) => {
              const range = q
                .eq('userId', userId)
                .eq('projectId', args.projectId!)
                .eq('deletedAt', undefined);
              if (args.from && args.to)
                return range.gte('date', args.from).lte('date', args.to);
              if (args.from) return range.gte('date', args.from);
              if (args.to)
                return range.gte('date', '0001-01-01').lte('date', args.to);
              return range;
            })
            .order('desc')
        : args.companyId
          ? ctx.db
              .query('entries')
              .withIndex('by_user_company_deleted_date', (q) => {
                const range = q
                  .eq('userId', userId)
                  .eq('companyId', args.companyId!)
                  .eq('deletedAt', undefined);
                if (args.from && args.to)
                  return range.gte('date', args.from).lte('date', args.to);
                if (args.from) return range.gte('date', args.from);
                if (args.to)
                  return range.gte('date', '0001-01-01').lte('date', args.to);
                return range;
              })
              .order('desc')
          : ctx.db
              .query('entries')
              .withIndex('by_user_deleted_date', (q) => {
                const range = q.eq('userId', userId).eq('deletedAt', undefined);
                if (args.from && args.to)
                  return range.gte('date', args.from).lte('date', args.to);
                if (args.from) return range.gte('date', args.from);
                if (args.to)
                  return range.gte('date', '0001-01-01').lte('date', args.to);
                return range;
              })
              .order('desc');
    const result = await source
      .filter((q) =>
        q.and(
          ...(args.status ? [q.eq(q.field('status'), args.status)] : []),
          ...(args.from || args.to ? [q.neq(q.field('date'), undefined)] : []),
          ...(args.category
            ? [
                q.or(
                  ...[
                    [args.category],
                    ...['technical', 'business', 'people']
                      .filter((c) => c !== args.category)
                      .flatMap((c) => [
                        [args.category!, c],
                        [c, args.category!],
                      ]),
                    ...[
                      ['technical', 'business', 'people'],
                      ['technical', 'people', 'business'],
                      ['business', 'technical', 'people'],
                      ['business', 'people', 'technical'],
                      ['people', 'technical', 'business'],
                      ['people', 'business', 'technical'],
                    ],
                  ].map((categories) =>
                    q.eq(q.field('impactCategories'), categories),
                  ),
                ),
              ]
            : []),
          ...(search && args.from ? [q.gte(q.field('date'), args.from)] : []),
          ...(search && args.to ? [q.lte(q.field('date'), args.to)] : []),
        ),
      )
      .paginate(args.paginationOpts);
    return {
      ...result,
      page: await Promise.all(result.page.map((entry) => decorate(ctx, entry))),
    };
  },
});

export const dashboard = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const company = await ctx.db
      .query('companies')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .order('desc')
      .first();
    const completed = ctx.db
      .query('journalCounts')
      .withIndex('by_user', (q) => q.eq('userId', userId));
    const [counts, drafts, recent, latest] = await Promise.all([
      completed.unique(),
      ctx.db
        .query('entries')
        .withIndex('by_user_deleted_status_updated', (q) =>
          q
            .eq('userId', userId)
            .eq('deletedAt', undefined)
            .eq('status', 'draft'),
        )
        .order('desc')
        .take(2),
      ctx.db
        .query('entries')
        .withIndex('by_user_deleted_status_date', (q) =>
          q
            .eq('userId', userId)
            .eq('deletedAt', undefined)
            .eq('status', 'completed'),
        )
        .order('desc')
        .take(3),
      ctx.db
        .query('entries')
        .withIndex('by_user_deleted_updated', (q) =>
          q.eq('userId', userId).eq('deletedAt', undefined),
        )
        .order('desc')
        .first(),
    ]);
    const context = latest;
    return {
      hasCompany: !!company,
      total: counts?.completed ?? 0,
      draft: drafts[0] ? await decorate(ctx, drafts[0]) : null,
      moreDrafts: drafts.length > 1,
      recent: await Promise.all(recent.map((entry) => decorate(ctx, entry))),
      context: context ? await decorate(ctx, context) : null,
    };
  },
});

// Existing Phase 3 entries need their combined search field populated once.
export const backfill = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor = null }) => {
    const page = await ctx.db
      .query('entries')
      .paginate({ cursor, numItems: 100 });
    for (const entry of page.page) {
      await ctx.db.patch('entries', entry._id, {
        searchText: `${entry.task ?? ''} ${entry.whatIDid ?? ''}`,
      });
      await countCompleted(ctx, entry);
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.history.backfill, {
        cursor: page.continueCursor,
      });
    return { processed: page.page.length, done: page.isDone };
  },
});
