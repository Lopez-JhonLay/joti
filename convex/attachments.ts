import { v, ConvexError } from 'convex/values';
import {
  query,
  internalQuery,
  mutation,
  internalMutation,
  httpAction,
} from './_generated/server';
import { api, internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { requireUserId } from './lib/auth';
import { requireOwnedEntry } from './lib/entries';
import {
  validateImage,
  matchesImageSignature,
  MAX_IMAGE_BYTES,
} from '../lib/attachment-validation';

function metadata(attachment: Doc<'attachments'>) {
  return {
    _id: attachment._id,
    entryId: attachment.entryId,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    fileSize: attachment.fileSize,
    createdAt: attachment.createdAt,
  };
}
async function requireAttachment(
  ctx: QueryCtx,
  attachmentId: Id<'attachments'>,
) {
  const userId = await requireUserId(ctx);
  const attachment = await ctx.db.get('attachments', attachmentId);
  if (!attachment || attachment.userId !== userId)
    throw new ConvexError('Image unavailable.');
  const entry = await requireOwnedEntry(ctx, attachment.entryId);
  if (entry.deletedAt !== undefined)
    throw new ConvexError('Image unavailable.');
  return attachment;
}

export const list = query({
  args: { entryId: v.id('entries') },
  handler: async (ctx, { entryId }) => {
    const entry = await requireOwnedEntry(ctx, entryId);
    if (entry.deletedAt !== undefined)
      throw new ConvexError('This entry is unavailable.');
    const attachments = await ctx.db
      .query('attachments')
      .withIndex('by_entry', (q) => q.eq('entryId', entryId))
      .collect();
    return attachments
      .filter((attachment) => attachment.userId === entry.userId)
      .map(metadata);
  },
});
export const get = query({
  args: { attachmentId: v.id('attachments') },
  handler: async (ctx, { attachmentId }) => {
    return metadata(await requireAttachment(ctx, attachmentId));
  },
});
export const file = internalQuery({
  args: { attachmentId: v.id('attachments') },
  handler: (ctx, { attachmentId }) => requireAttachment(ctx, attachmentId),
});
export const remove = mutation({
  args: { attachmentId: v.id('attachments') },
  handler: async (ctx, { attachmentId }) => {
    const userId = await requireUserId(ctx);
    const attachment = await ctx.db.get('attachments', attachmentId);
    if (!attachment || attachment.userId !== userId)
      throw new ConvexError('Image unavailable.');
    const entry = await requireOwnedEntry(ctx, attachment.entryId);
    if (entry.deletedAt !== undefined)
      throw new ConvexError('Image unavailable.');
    await ctx.storage.delete(attachment.storageId);
    await ctx.db.delete('attachments', attachmentId);
  },
});
// Only the authenticated HTTP upload handler can associate newly stored bytes.
export const finishUpload = internalMutation({
  args: {
    userId: v.id('users'),
    entryId: v.id('entries'),
    storageId: v.id('_storage'),
    fileName: v.string(),
    mimeType: v.string(),
    fileSize: v.number(),
    uploadKey: v.string(),
  },
  handler: async (ctx, args) => {
    if ((await requireUserId(ctx)) !== args.userId)
      throw new ConvexError('Image unavailable.');
    validateImage(args.fileSize, args.mimeType);
    const entry = await ctx.db.get('entries', args.entryId);
    const company = entry && (await ctx.db.get('companies', entry.companyId));
    const project = entry && (await ctx.db.get('projects', entry.projectId));
    if (
      !entry ||
      entry.userId !== args.userId ||
      entry.deletedAt !== undefined ||
      company?.userId !== args.userId ||
      project?.userId !== args.userId ||
      project.companyId !== entry.companyId
    )
      throw new ConvexError('This entry is unavailable.');
    const existing = await ctx.db
      .query('attachments')
      .withIndex('by_user_key', (q) =>
        q.eq('userId', args.userId).eq('uploadKey', args.uploadKey),
      )
      .unique();
    if (existing) {
      if (existing.entryId !== args.entryId)
        throw new ConvexError('Upload conflict.');
      await ctx.storage.delete(args.storageId);
      return existing._id;
    }
    const storage = await ctx.db.system.get('_storage', args.storageId);
    if (
      !storage ||
      storage.size !== args.fileSize ||
      storage.contentType !== args.mimeType
    )
      throw new ConvexError('Invalid image.');
    return ctx.db.insert('attachments', { ...args, createdAt: Date.now() });
  },
});

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};
export const upload = httpAction(async (ctx, request) => {
  let storageId: Id<'_storage'> | undefined;
  try {
    const url = new URL(request.url);
    const entryId = url.searchParams.get('entryId') as Id<'entries'>;
    const entry = await ctx.runQuery(api.entries.get, { entryId });
    if (!entry) return new Response('Entry unavailable.', { status: 404 });
    const userId = entry.entry.userId;
    const mimeType = request.headers.get('content-type')?.split(';')[0] ?? '';
    const fileName =
      url.searchParams.get('fileName')?.trim().slice(0, 200) || 'Evidence';
    const uploadKey = request.headers.get('x-upload-key') ?? '';
    if (uploadKey.length < 16 || uploadKey.length > 128)
      throw new Error('Invalid upload.');
    // Bound the request while reading; never buffer an unbounded body.
    const reader = request.body?.getReader();
    if (!reader) throw new Error('No image provided.');
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new Error('Choose an image up to 5 MB.');
      }
      chunks.push(new Uint8Array(value));
    }
    validateImage(size, mimeType);
    const blob = new Blob(chunks, { type: mimeType });
    if (
      !matchesImageSignature(
        new Uint8Array(await blob.slice(0, 12).arrayBuffer()),
        mimeType,
      )
    )
      throw new Error('The image format does not match its contents.');
    storageId = await ctx.storage.store(blob);
    const attachmentId = await ctx.runMutation(
      internal.attachments.finishUpload,
      {
        userId,
        entryId,
        storageId,
        fileName,
        mimeType,
        fileSize: size,
        uploadKey,
      },
    );
    return Response.json({ attachmentId }, { headers: privateHeaders });
  } catch {
    if (storageId) await ctx.storage.delete(storageId);
    return new Response(
      'Image was not uploaded. Check your session, format and 5 MB limit, then retry.',
      { status: 400, headers: privateHeaders },
    );
  }
});
export const image = httpAction(async (ctx, request) => {
  try {
    const attachmentId = new URL(request.url).searchParams.get(
      'id',
    ) as Id<'attachments'>;
    const attachment = await ctx.runQuery(internal.attachments.file, {
      attachmentId,
    });
    const blob = await ctx.storage.get(attachment.storageId);
    if (!blob) throw new Error('Unavailable');
    return new Response(blob, {
      headers: { ...privateHeaders, 'Content-Type': attachment.mimeType },
    });
  } catch {
    return new Response('Image unavailable.', {
      status: 404,
      headers: privateHeaders,
    });
  }
});
export const cleanup = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.system
      .query('_storage')
      .paginate({ cursor, numItems: 100 });
    for (const file of page.page) {
      if (file._creationTime > Date.now() - 24 * 60 * 60 * 1000) continue;
      const linked = await ctx.db
        .query('attachments')
        .withIndex('by_storage', (q) => q.eq('storageId', file._id))
        .first();
      if (!linked) await ctx.storage.delete(file._id);
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.attachments.cleanup, {
        cursor: page.continueCursor,
      });
  },
});
