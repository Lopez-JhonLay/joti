import { paginationOptsValidator } from 'convex/server';
import { query } from './_generated/server';
import { requireUserId } from './lib/auth';
import { requireCompanyProject } from './lib/organization';
import { entryCsvRow } from '../lib/csv';

export const page = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const userId = await requireUserId(ctx);
    const result = await ctx.db
      .query('entries')
      .withIndex('by_user_deleted_date', (q) =>
        q.eq('userId', userId).eq('deletedAt', undefined),
      )
      .order('desc')
      .paginate({
        ...paginationOpts,
        numItems: Math.min(3, paginationOpts.numItems),
      });
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (entry) => {
          const { company, project } = await requireCompanyProject(
            ctx,
            entry.companyId,
            entry.projectId,
          );
          return entryCsvRow(entry, company.name, project.name);
        }),
      ),
    };
  },
});
