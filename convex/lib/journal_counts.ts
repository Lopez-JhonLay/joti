import type { MutationCtx } from '../_generated/server';
import type { Doc } from '../_generated/dataModel';
export async function countCompleted(ctx: MutationCtx, entry: Doc<'entries'>) {
  if (
    entry.countedCompleted ||
    entry.status !== 'completed' ||
    entry.deletedAt !== undefined
  )
    return;
  const count = await ctx.db
    .query('journalCounts')
    .withIndex('by_user', (q) => q.eq('userId', entry.userId))
    .unique();
  if (count)
    await ctx.db.patch('journalCounts', count._id, {
      completed: count.completed + 1,
    });
  else
    await ctx.db.insert('journalCounts', {
      userId: entry.userId,
      completed: 1,
    });
  await ctx.db.patch('entries', entry._id, { countedCompleted: true });
}
