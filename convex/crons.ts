import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';
const crons = cronJobs();
crons.interval('expire Trash', { hours: 1 }, internal.trash.cleanup, {
  cursor: null,
});
crons.interval(
  'clean abandoned evidence',
  { hours: 24 },
  internal.attachments.cleanup,
  { cursor: null },
);
export default crons;
