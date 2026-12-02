import { defineTestApp } from 'convex-test';
import schema from '../convex/schema';
import * as entries from '../convex/entries';
import * as companies from '../convex/companies';
import * as projects from '../convex/projects';
import * as history from '../convex/history';
import * as trash from '../convex/trash';
import * as exports from '../convex/exports';
import * as attachments from '../convex/attachments';
import { EMPTY_ENTRY } from '../lib/entry-validation';
import { CSV_HEADER, csvCell } from '../lib/csv';

jest.mock('@convex-dev/auth/server', () => ({
  getAuthUserId: async (ctx: {
    auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
  }) => (await ctx.auth.getUserIdentity())?.subject ?? null,
}));
const app = defineTestApp({ schema }).defineModules({
  entries,
  companies,
  projects,
  history,
  trash,
  exports,
  attachments,
});
const paginationOpts = { cursor: null, numItems: 5 };
test('scheduled cleanup drains multiple pages without deleting active or recent Trash entries', async () => {
  jest.useFakeTimers();
  try {
    const { t, complete, owner } = await setup();
    await owner.mutation(app.api.trash.move, {
      entryId: complete._id,
      expectedRevision: complete.revision,
    });
    await t.run(async (ctx) => {
      const { _id, _creationTime, ...fields } = complete;
      void _id;
      void _creationTime;
      for (let i = 0; i < 55; i++)
        await ctx.db.insert('entries', {
          ...fields,
          countedCompleted: false,
          deletedAt: Date.now() - trash.RETENTION_MS - 1,
        });
    });
    await t.mutation(app.internal.trash.cleanup, { cursor: null });
    await t.finishAllScheduledFunctions(() => jest.runAllTimers());
    expect(
      await t.run((ctx) => ctx.db.query('entries').collect()),
    ).toHaveLength(1);
  } finally {
    jest.useRealTimers();
  }
});

test('archived projects retain their restored historical entry', async () => {
  const { t, owner, complete, project } = await setup();
  await owner.mutation(app.api.trash.move, {
    entryId: complete._id,
    expectedRevision: complete.revision,
  });
  await t.run((ctx) =>
    ctx.db.patch('projects', project._id, {
      isGeneral: false,
      status: 'archived',
    }),
  );
  await owner.mutation(app.api.trash.restore, {
    entryId: complete._id,
    expectedRevision: complete.revision + 1,
  });
  expect(
    (await owner.query(app.api.entries.get, { entryId: complete._id }))?.project
      .status,
  ).toBe('archived');
});
async function setup() {
  const t = app.createTest();
  const userId = await t.run((ctx) => ctx.db.insert('users', {}));
  const other = await t.run((ctx) => ctx.db.insert('users', {}));
  const owner = t.withIdentity({ subject: userId });
  const stranger = t.withIdentity({ subject: other });
  const companyId = await owner.mutation(app.api.companies.create, {
    name: 'Northstar, Inc.',
  });
  const project = (await owner.query(app.api.projects.general, { companyId }))!;
  const values = {
    ...EMPTY_ENTRY,
    impactCategories: [],
    impactStatus: 'pending' as const,
    companyId,
    projectId: project._id,
    task: '=SUM(1,2)',
    whatIDid: 'First "line"\nNext line',
    date: '2026-12-01',
    notesAndPraise: 'Thank you, team',
  };
  const entry = await owner.mutation(app.api.entries.create, {
    ...values,
    creationKey: 'test-data-management-entry',
  });
  const complete = await owner.mutation(app.api.entries.complete, {
    ...values,
    entryId: entry._id,
    expectedRevision: entry.revision,
    writeId: 'test-data-management-complete',
  });
  return { t, owner, stranger, complete, values, userId, project, companyId };
}
test('move and restore are idempotent, update dashboard counts and hide entries from every normal view', async () => {
  const { owner, complete, companyId, project } = await setup();
  const args = { entryId: complete._id, expectedRevision: complete.revision };
  await owner.mutation(app.api.trash.move, args);
  await owner.mutation(app.api.trash.move, args);
  expect(
    await owner.query(app.api.entries.get, { entryId: complete._id }),
  ).toBeNull();
  expect((await owner.query(app.api.history.dashboard, {})).total).toBe(0);
  for (const scope of [{}, { companyId }, { projectId: project._id }])
    expect(
      (await owner.query(app.api.entries.list, { ...scope, paginationOpts }))
        .page,
    ).toHaveLength(0);
  expect(
    (
      await owner.query(app.api.history.list, {
        search: 'First',
        paginationOpts,
      })
    ).page,
  ).toHaveLength(0);
  expect(
    (await owner.query(app.api.exports.page, { paginationOpts })).page,
  ).toHaveLength(0);
  const deleted = (await owner.query(app.api.trash.list, { paginationOpts }))
    .page[0];
  await owner.mutation(app.api.trash.restore, {
    entryId: deleted._id,
    expectedRevision: deleted.revision,
  });
  await owner.mutation(app.api.trash.restore, {
    entryId: deleted._id,
    expectedRevision: deleted.revision,
  });
  expect((await owner.query(app.api.history.dashboard, {})).total).toBe(1);
});
test('cross-user and anonymous callers cannot read exports or change Trash; stale writes fail', async () => {
  const { t, owner, stranger, complete } = await setup();
  const args = { entryId: complete._id, expectedRevision: complete.revision };
  await expect(
    owner.mutation(app.api.trash.move, { ...args, expectedRevision: 1 }),
  ).rejects.toThrow();
  for (const caller of [t, stranger]) {
    await expect(caller.mutation(app.api.trash.move, args)).rejects.toThrow();
    await expect(
      caller.mutation(app.api.trash.restore, args),
    ).rejects.toThrow();
    await expect(caller.mutation(app.api.trash.remove, args)).rejects.toThrow();
  }
  await expect(
    t.query(app.api.exports.page, { paginationOpts }),
  ).rejects.toThrow();
  await expect(
    t.query(app.api.trash.list, { paginationOpts }),
  ).rejects.toThrow();
  expect(
    (await stranger.query(app.api.exports.page, { paginationOpts })).page,
  ).toEqual([]);
  expect(
    (await stranger.query(app.api.trash.list, { paginationOpts })).page,
  ).toEqual([]);
});
test('retention is strict at 30 days; invalid relationships cannot be restored', async () => {
  const { t, owner, complete, project } = await setup();
  const now = Date.now();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
  try {
    await owner.mutation(app.api.trash.move, {
      entryId: complete._id,
      expectedRevision: complete.revision,
    });
    const args = {
      entryId: complete._id,
      expectedRevision: complete.revision + 1,
    };
    clock.mockReturnValue(now + trash.RETENTION_MS - 1);
    await owner.mutation(app.api.trash.restore, args);
    await owner.mutation(app.api.trash.move, {
      ...args,
      expectedRevision: args.expectedRevision + 1,
    });
    clock.mockReturnValue(now + 2 * trash.RETENTION_MS - 1);
    await expect(
      owner.mutation(app.api.trash.restore, {
        ...args,
        expectedRevision: args.expectedRevision + 2,
      }),
    ).rejects.toThrow('no longer');
    clock.mockReturnValue(now);
    await t.run((ctx) => ctx.db.delete('projects', project._id));
    await expect(
      owner.mutation(app.api.trash.restore, {
        ...args,
        expectedRevision: args.expectedRevision + 2,
      }),
    ).rejects.toThrow();
  } finally {
    clock.mockRestore();
  }
});
test('cleanup preserves unexpired files and permanently removes expired entry metadata and images', async () => {
  const { t, owner, complete, userId } = await setup();
  const storageId = await t.run((ctx) =>
    ctx.storage.store(new Blob(['image'], { type: 'image/png' })),
  );
  const attachmentId = await t.run((ctx) =>
    ctx.db.insert('attachments', {
      entryId: complete._id,
      userId,
      storageId,
      fileName: 'proof.png',
      fileSize: 5,
      mimeType: 'image/png',
      uploadKey: 'cleanup-image-key',
      createdAt: Date.now(),
    }),
  );
  await owner.mutation(app.api.trash.move, {
    entryId: complete._id,
    expectedRevision: complete.revision,
  });
  await t.mutation(app.internal.trash.purge, { entryId: complete._id });
  expect(await t.run(async (ctx) => !!(await ctx.storage.get(storageId)))).toBe(
    true,
  );
  await expect(
    owner.query(app.api.attachments.get, { attachmentId }),
  ).rejects.toThrow();
  await t.run((ctx) =>
    ctx.db.patch('entries', complete._id, {
      deletedAt: Date.now() - trash.RETENTION_MS,
    }),
  );
  await t.mutation(app.internal.trash.purge, { entryId: complete._id });
  expect(await t.run(async (ctx) => !!(await ctx.storage.get(storageId)))).toBe(
    false,
  );
  expect(
    await t.run((ctx) => ctx.db.get('attachments', attachmentId)),
  ).toBeNull();
  expect(await t.run((ctx) => ctx.db.get('entries', complete._id))).toBeNull();
});
test('permanent delete is confirmed-only UI API, rejects active entries and permits response retries', async () => {
  const { t, owner, complete } = await setup();
  const args = { entryId: complete._id, expectedRevision: complete.revision };
  await expect(owner.mutation(app.api.trash.remove, args)).rejects.toThrow();
  await owner.mutation(app.api.trash.move, args);
  await owner.mutation(app.api.trash.remove, {
    ...args,
    expectedRevision: args.expectedRevision + 1,
  });
  await owner.mutation(app.api.trash.remove, {
    ...args,
    expectedRevision: args.expectedRevision + 1,
  });
  expect(await t.run((ctx) => ctx.db.get('entries', complete._id))).toBeNull();
});
test('CSV includes real names, multiline text, ISO dates, notes, drafts and formula escaping with pagination', async () => {
  const { owner, values } = await setup();
  await owner.mutation(app.api.entries.create, {
    ...values,
    task: 'Draft',
    creationKey: 'data-management-second',
  });
  const first = await owner.query(app.api.exports.page, {
    paginationOpts: { cursor: null, numItems: 1 },
  });
  const second = await owner.query(app.api.exports.page, {
    paginationOpts: { cursor: first.continueCursor, numItems: 1 },
  });
  const csv = CSV_HEADER + first.page.join('') + second.page.join('');
  expect(csv.startsWith('\uFEFF')).toBe(true);
  expect(csv).toContain('"Northstar, Inc."');
  expect(csv).toContain('"General / Adhoc"');
  expect(csv).toContain('"2026-12-01"');
  expect(csv).toContain('"\'=SUM(1,2)"');
  expect(csv).toContain('"First ""line""\nNext line"');
  expect(csv).toContain('"Thank you, team"');
  expect(csv).toContain('"draft"\r\n');
  expect(csv).toContain('"completed"\r\n');
});
test.each([
  '=1+1',
  '+cmd',
  '-2+3',
  '@SUM(A1)',
  '  =1',
  '\t=1',
  '\r\n@cmd',
  '\u0000=1',
])('CSV neutralizes formula-like input %p', (value) => {
  expect(csvCell(value).startsWith('"\'')).toBe(true);
});
