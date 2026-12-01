import { defineTestApp } from 'convex-test';
import schema from '../convex/schema';
import * as entries from '../convex/entries';
import * as companies from '../convex/companies';
import * as projects from '../convex/projects';
import * as history from '../convex/history';
import * as attachments from '../convex/attachments';
import * as http from '../convex/http';
import { EMPTY_ENTRY } from '../lib/entry-validation';
import {
  MAX_IMAGE_BYTES,
  validateImage,
  matchesImageSignature,
} from '../lib/attachment-validation';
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
  attachments,
  http,
});
const paginationOpts = { cursor: null, numItems: 5 };
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
async function setup() {
  const t = app.createTest();
  const userId = await t.run((ctx) => ctx.db.insert('users', {}));
  const otherUserId = await t.run((ctx) => ctx.db.insert('users', {}));
  const owner = t.withIdentity({ subject: userId });
  const stranger = t.withIdentity({ subject: otherUserId });
  const companyId = await owner.mutation(app.api.companies.create, {
    name: 'Northstar',
  });
  const project = await owner.query(app.api.projects.general, { companyId });
  if (!project) throw new Error('Missing general');
  async function create(index: number, complete = true) {
    const entry = await owner.mutation(app.api.entries.create, {
      ...EMPTY_ENTRY,
      impactStatus: 'pending',
      companyId,
      projectId: project!._id,
      creationKey: `create-history-${index.toString().padStart(6, '0')}`,
      date: `2026-11-${(index + 1).toString().padStart(2, '0')}`,
      task: `Release ${index}`,
      whatIDid:
        index % 2 ? 'Improved checkout stability' : 'Documented onboarding',
      impactCategories: index % 2 ? ['people', 'technical'] : ['business'],
    });
    if (!complete) return entry;
    return owner.mutation(app.api.entries.complete, {
      ...EMPTY_ENTRY,
      impactStatus: 'pending',
      companyId,
      projectId: project!._id,
      entryId: entry._id,
      expectedRevision: 1,
      writeId: `complete-history-${index.toString().padStart(6, '0')}`,
      date: entry.date,
      task: entry.task,
      whatIDid: entry.whatIDid,
      impactCategories: entry.impactCategories,
    });
  }
  async function attach(
    entryId: Parameters<
      typeof owner.query<typeof app.api.entries.get>
    >[1]['entryId'],
    key = 'upload-request-key-0001',
  ) {
    const storageId = await t.run((ctx) =>
      ctx.storage.store(new Blob([png], { type: 'image/png' })),
    );
    const attachmentId = await owner.mutation(
      app.internal.attachments.finishUpload,
      {
        userId,
        entryId,
        storageId,
        fileName: 'evidence.png',
        mimeType: 'image/png',
        fileSize: png.length,
        uploadKey: key,
      },
    );
    return { storageId, attachmentId };
  }
  return { t, owner, stranger, userId, companyId, project, create, attach };
}
test('timeline paginates five then three without duplicates in descending work dates', async () => {
  const { owner, create } = await setup();
  for (let i = 0; i < 9; i++) await create(i);
  const first = await owner.query(app.api.history.list, { paginationOpts });
  const second = await owner.query(app.api.history.list, {
    paginationOpts: { cursor: first.continueCursor, numItems: 3 },
  });
  const third = await owner.query(app.api.history.list, {
    paginationOpts: { cursor: second.continueCursor, numItems: 3 },
  });
  const dates = [...first.page, ...second.page, ...third.page].map(
    (e) => e.date,
  );
  expect(first.page).toHaveLength(5);
  expect(second.page).toHaveLength(3);
  expect(third.page).toHaveLength(1);
  expect(new Set(dates).size).toBe(9);
  expect(dates).toEqual([...dates].sort().reverse());
  expect(first.page[0]).toMatchObject({
    companyName: 'Northstar',
    projectName: 'General / Adhoc',
  });
});
test('title/description search combines company, project, date, impact membership and status before pagination', async () => {
  const { owner, companyId, project, create } = await setup();
  for (let i = 0; i < 8; i++) await create(i, i !== 5);
  const result = await owner.query(app.api.history.list, {
    paginationOpts,
    search: 'checkout',
    companyId,
    projectId: project._id,
    from: '2026-11-02',
    to: '2026-11-06',
    category: 'technical',
    status: 'completed',
  });
  expect(result.page.map((e) => e.task).sort()).toEqual([
    'Release 1',
    'Release 3',
  ]);
  expect(
    (
      await owner.query(app.api.history.list, {
        search: 'Release 7',
        paginationOpts: { cursor: null, numItems: 20 },
      })
    ).page.some((e) => e.task === 'Release 7'),
  ).toBe(true);
  expect(
    (
      await owner.query(app.api.history.list, {
        paginationOpts,
        category: 'business',
        status: 'draft',
      })
    ).page,
  ).toEqual([]);
  await expect(
    owner.query(app.api.history.list, {
      paginationOpts,
      from: '2026-11-30',
      to: '2026-11-01',
    }),
  ).rejects.toThrow();
});
test('history and dashboard isolate users and Trash; counts survive retries and migration', async () => {
  const { t, owner, stranger, create } = await setup();
  await create(0);
  await create(1);
  const draft = await create(2, false);
  expect(await owner.query(app.api.history.dashboard, {})).toMatchObject({
    total: 2,
    hasCompany: true,
    draft: { _id: draft._id },
    context: { _id: draft._id },
  });
  expect(
    (await stranger.query(app.api.history.list, { paginationOpts })).page,
  ).toEqual([]);
  expect(await stranger.query(app.api.history.dashboard, {})).toMatchObject({
    total: 0,
    hasCompany: false,
  });
  await owner.mutation(app.api.entries.discard, {
    entryId: draft._id,
    expectedRevision: 1,
    writeId: 'discard-history-draft-0001',
  });
  expect((await owner.query(app.api.history.dashboard, {})).draft).toBeNull();
  await t.mutation(app.internal.history.backfill, { cursor: null });
  await t.mutation(app.internal.history.backfill, { cursor: null });
  expect((await owner.query(app.api.history.dashboard, {})).total).toBe(2);
  await expect(
    t.query(app.api.history.list, { paginationOpts }),
  ).rejects.toThrow('UNAUTHENTICATED');
});
test('foreign organization IDs and mismatched company/project filters are rejected', async () => {
  const { owner, stranger, companyId, project } = await setup();
  await expect(
    stranger.query(app.api.history.list, { paginationOpts, companyId }),
  ).rejects.toThrow();
  await expect(
    stranger.query(app.api.history.list, {
      paginationOpts,
      projectId: project._id,
    }),
  ).rejects.toThrow();
  const second = await owner.mutation(app.api.companies.create, {
    name: 'Other',
  });
  await expect(
    owner.query(app.api.history.list, {
      paginationOpts,
      companyId: second,
      projectId: project._id,
    }),
  ).rejects.toThrow();
});
test('attachment metadata and removal require ownership; deleted entries hide evidence but retain bytes', async () => {
  const { t, owner, stranger, create, attach } = await setup();
  const draft = await create(0, false);
  const { attachmentId, storageId } = await attach(draft._id);
  expect(
    await owner.query(app.api.attachments.list, { entryId: draft._id }),
  ).toHaveLength(1);
  for (const actor of [t, stranger]) {
    await expect(
      actor.query(app.api.attachments.get, { attachmentId }),
    ).rejects.toThrow();
    await expect(
      actor.query(app.api.attachments.list, { entryId: draft._id }),
    ).rejects.toThrow();
    await expect(
      actor.mutation(app.api.attachments.remove, { attachmentId }),
    ).rejects.toThrow();
  }
  await owner.mutation(app.api.entries.discard, {
    entryId: draft._id,
    expectedRevision: 1,
    writeId: 'discard-evidence-draft-0001',
  });
  await expect(
    owner.query(app.api.attachments.get, { attachmentId }),
  ).rejects.toThrow();
  expect(
    await t.run(async (ctx) => (await ctx.storage.get(storageId)) !== null),
  ).toBe(true);
});
test('removal deletes bytes and metadata; retried upload keys associate only once', async () => {
  const { t, owner, create, attach } = await setup();
  const entry = await create(0);
  const first = await attach(entry._id);
  const retry = await attach(entry._id);
  expect(retry.attachmentId).toBe(first.attachmentId);
  expect(
    await t.run(
      async (ctx) => (await ctx.storage.get(retry.storageId)) !== null,
    ),
  ).toBe(false);
  await owner.mutation(app.api.attachments.remove, {
    attachmentId: first.attachmentId,
  });
  expect(
    await t.run(
      async (ctx) => (await ctx.storage.get(first.storageId)) !== null,
    ),
  ).toBe(false);
  expect(
    await owner.query(app.api.attachments.list, { entryId: entry._id }),
  ).toEqual([]);
});
test('cleanup removes old orphan bytes and retains linked files, Trash and new uploads', async () => {
  const { t, owner, create, attach } = await setup();
  jest.useFakeTimers();
  try {
    const draft = await create(0, false);
    const linked = await attach(draft._id);
    const orphan = await t.run((ctx) =>
      ctx.storage.store(new Blob([png], { type: 'image/png' })),
    );
    await owner.mutation(app.api.entries.discard, {
      entryId: draft._id,
      expectedRevision: 1,
      writeId: 'discard-cleanup-draft-0001',
    });
    jest.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
    const recent = await t.run((ctx) =>
      ctx.storage.store(new Blob([png], { type: 'image/png' })),
    );
    await t.mutation(app.internal.attachments.cleanup, { cursor: null });
    expect(
      await t.run(async (ctx) => (await ctx.storage.get(orphan)) !== null),
    ).toBe(false);
    expect(
      await t.run(
        async (ctx) => (await ctx.storage.get(linked.storageId)) !== null,
      ),
    ).toBe(true);
    expect(
      await t.run(async (ctx) => (await ctx.storage.get(recent)) !== null),
    ).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});
test('size, MIME and magic bytes reject unsupported and disguised evidence', () => {
  expect(() => validateImage(MAX_IMAGE_BYTES, 'image/png')).not.toThrow();
  for (const size of [0, -1, MAX_IMAGE_BYTES + 1, Infinity])
    expect(() => validateImage(size, 'image/png')).toThrow();
  for (const mime of ['image/svg+xml', 'text/html', 'image/gif', 'image/heic'])
    expect(() => validateImage(100, mime)).toThrow();
  expect(matchesImageSignature(png, 'image/png')).toBe(true);
  expect(matchesImageSignature(png, 'image/jpeg')).toBe(false);
  expect(
    matchesImageSignature(new Uint8Array([255, 216, 255]), 'image/jpeg'),
  ).toBe(true);
  expect(
    matchesImageSignature(
      new TextEncoder().encode('RIFF1234WEBP'),
      'image/webp',
    ),
  ).toBe(true);
});

test('HTTP delivery authenticates every request and never exposes a storage URL', async () => {
  const { t, owner, stranger, create, attach } = await setup();
  const entry = await create(0);
  const { attachmentId } = await attach(entry._id);
  expect(
    await owner.query(app.api.attachments.get, { attachmentId }),
  ).not.toHaveProperty('storageId');
  expect(
    (await owner.query(app.api.attachments.list, { entryId: entry._id }))[0],
  ).not.toHaveProperty('uploadKey');
  for (const actor of [t, stranger]) {
    expect(
      (await actor.fetch(`/evidence/image?id=${attachmentId}`)).status,
    ).toBe(404);
  }
  const response = await owner.fetch(`/evidence/image?id=${attachmentId}`);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(response.headers.get('content-type')).toBe('image/png');
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
});

test('indexed history, full-text search and dashboard stay within a 40-document read budget with 300 entries', async () => {
  const t = app.createTest({ transactionLimits: { documentsRead: 40 } });
  const userId = await t.run((ctx) => ctx.db.insert('users', {}));
  const owner = t.withIdentity({ subject: userId });
  const companyId = await owner.mutation(app.api.companies.create, {
    name: 'Focused company',
  });
  const otherCompanyId = await owner.mutation(app.api.companies.create, {
    name: 'Other company',
  });
  const project = await owner.query(app.api.projects.general, { companyId });
  const otherProject = await owner.query(app.api.projects.general, {
    companyId: otherCompanyId,
  });
  if (!project || !otherProject) throw new Error('Missing category');
  await t.run(async (ctx) => {
    for (let i = 0; i < 300; i++)
      await ctx.db.insert('entries', {
        userId,
        companyId: i < 20 ? companyId : otherCompanyId,
        projectId: i < 20 ? project._id : otherProject._id,
        task: i === 0 ? 'needleunique' : `Other work ${i}`,
        whatIDid: 'Work description '.repeat(100),
        searchText: i === 0 ? 'needleunique' : `Other work ${i}`,
        status: 'completed',
        date: '2026-11-26',
        impactCategories: ['technical', 'people'],
        impactStatus: 'known',
        revision: 1,
        countedCompleted: true,
        createdAt: i,
        updatedAt: i,
      });
    await ctx.db.insert('journalCounts', { userId, completed: 300 });
  });
  expect(
    (
      await owner.query(app.api.history.list, {
        paginationOpts,
        companyId,
        projectId: project._id,
        category: 'technical',
        from: '2026-11-26',
        to: '2026-11-26',
        status: 'completed',
      })
    ).page,
  ).toHaveLength(5);
  expect(
    (
      await owner.query(app.api.history.list, {
        paginationOpts,
        search: 'needleunique',
      })
    ).page,
  ).toHaveLength(1);
  expect((await owner.query(app.api.history.dashboard, {})).total).toBe(300);
});

test('HTTP upload validates bytes, size and ownership before association', async () => {
  const { t, owner, stranger, create } = await setup();
  const entry = await create(0);
  const url = `/evidence/upload?entryId=${entry._id}&fileName=proof.png`;
  const options = {
    method: 'POST',
    headers: {
      'Content-Type': 'image/png',
      'X-Upload-Key': 'http-upload-request-0001',
    },
    body: png,
  };
  expect((await t.fetch(url, options)).status).toBe(400);
  expect((await stranger.fetch(url, options)).status).toBe(404);
  expect(
    (await owner.fetch(url, { ...options, body: new Uint8Array([1, 2, 3]) }))
      .status,
  ).toBe(400);
  expect(
    (
      await owner.fetch(url, {
        ...options,
        body: new Uint8Array(MAX_IMAGE_BYTES + 1),
      })
    ).status,
  ).toBe(400);
  const response = await owner.fetch(url, options);
  expect(response.status).toBe(200);
  expect(
    await owner.query(app.api.attachments.list, { entryId: entry._id }),
  ).toHaveLength(1);
  expect((await owner.fetch(url, options)).status).toBe(200);
  expect(
    await owner.query(app.api.attachments.list, { entryId: entry._id }),
  ).toHaveLength(1);
});
