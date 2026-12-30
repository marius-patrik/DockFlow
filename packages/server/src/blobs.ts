import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, gt } from 'drizzle-orm';
import { z } from 'zod';
import { abortMultipartBlobUpload } from './abort-multipart-blob-upload';
import type { BlobStore } from './blob-store';
import { BlobUploadError, MULTIPART_MAX_BYTES } from './blob-upload';
import { completeMultipartBlobUpload } from './complete-multipart-blob-upload';
import { blobs, fileVersions } from './db/schema';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { encodeTupleCursor } from './encode-tuple-cursor';
import { initiateMultipartBlobUpload } from './initiate-multipart-blob-upload';
import { LocalBlobStore } from './blob-store';
import { isSha256 } from './is-sha256';
import { keysetPage } from './keyset-page';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';
import { requireTupleCursor } from './require-keyset-cursor';
import { requireNodeReadAccess } from './require-node-read-access';
import { resolveBlobStore } from './s3-blob-store';
import { uploadBlob } from './upload-blob';

/**
 * Blob upload/download procedures (DB-8, issue #323): workspace
 * members upload bytes (base64, capped before decode like file
 * uploads) into the content-addressed store; every upload versions a
 * node and audits. Reads resolve through `file_versions` behind the
 * inherited node-access gate (`node-read-access.ts`): workspace
 * membership inherited through folder ancestry grants the read, a
 * cross-tenant, foreign-parented or trashed node fails closed, and
 * knowing a sha256 alone never grants bytes.
 */

const MAX_BLOB_BYTES = 10 * 1024 * 1024;

let store: BlobStore | undefined;
function blobStore(): BlobStore {
  store ??= resolveBlobStore();
  return store;
}

function multipartMaxBytes(): number {
  const raw = process.env.DOCKFLOW_BLOB_MULTIPART_MAX_BYTES;
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : MULTIPART_MAX_BYTES;
}

function workspaceQuotaBytes(): number | null {
  const raw = process.env.DOCKFLOW_WORKSPACE_QUOTA_BYTES;
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export const blobsRouter = t.router({
  upload: protectedProcedure
    .input(
      z.object({
        workspaceId: z.string().uuid(),
        nodeId: z.string().uuid().optional(),
        name: z.string().min(1).max(255).optional(),
        /** Named version label (§10), stored on the file_versions row. */
        versionName: z.string().trim().min(1).max(255).optional(),
        contentType: z.string().min(1).max(255).nullish(),
        dataBase64: z.string().max(14_000_000),
        expectedSha256: z
          .string()
          .refine(isSha256, 'expectedSha256 must be lowercase sha256 hex')
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let bytes: Buffer;
      try {
        bytes = decodeBase64WithCap(input.dataBase64, MAX_BLOB_BYTES);
      } catch {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Blob exceeds 10 MB' });
      }
      try {
        return await uploadBlob(requireDb(), blobStore(), {
          userId: ctx.session.user.id,
          workspaceId: input.workspaceId,
          nodeId: input.nodeId,
          name: input.name,
          versionName: input.versionName,
          contentType: input.contentType ?? null,
          bytes,
          expectedSha256: input.expectedSha256,
          quotaBytes: workspaceQuotaBytes(),
          requestId: ctx.requestId ?? null,
        });
      } catch (error) {
        if (error instanceof BlobUploadError) {
          throw new TRPCError({ code: error.code, message: error.message });
        }
        throw error;
      }
    }),

  /**
   * Presigned multipart direct-to-bucket upload for large files
   * (row 27): initiate mints part URLs after membership/node/quota
   * gates, the client PUTs parts to the bucket, complete verifies
   * hash/size server-side and commits version + outbox event.
   */
  multipartInitiate: protectedProcedure
    .input(
      z.object({
        workspaceId: z.string().uuid(),
        nodeId: z.string().uuid().optional(),
        name: z.string().min(1).max(255).optional(),
        versionName: z.string().trim().min(1).max(255).optional(),
        contentType: z.string().min(1).max(255).nullish(),
        sha256: z.string().refine(isSha256, 'sha256 must be lowercase sha256 hex'),
        sizeBytes: z.number().int().min(1),
        partSizeBytes: z.number().int().min(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await initiateMultipartBlobUpload(requireDb(), blobStore(), {
          userId: ctx.session.user.id,
          workspaceId: input.workspaceId,
          nodeId: input.nodeId,
          name: input.name,
          versionName: input.versionName,
          contentType: input.contentType ?? null,
          sha256: input.sha256,
          sizeBytes: input.sizeBytes,
          partSizeBytes: input.partSizeBytes,
          maxBytes: multipartMaxBytes(),
          quotaBytes: workspaceQuotaBytes(),
          requestId: ctx.requestId ?? null,
        });
      } catch (error) {
        if (error instanceof BlobUploadError) {
          throw new TRPCError({ code: error.code, message: error.message });
        }
        throw error;
      }
    }),

  multipartComplete: protectedProcedure
    .input(
      z.object({
        workspaceId: z.string().uuid(),
        nodeId: z.string().uuid().optional(),
        name: z.string().min(1).max(255).optional(),
        versionName: z.string().trim().min(1).max(255).optional(),
        contentType: z.string().min(1).max(255).nullish(),
        sha256: z.string().refine(isSha256, 'sha256 must be lowercase sha256 hex'),
        sizeBytes: z.number().int().min(1),
        uploadId: z.string().min(1).max(1024).nullish(),
        parts: z
          .array(
            z.object({
              partNumber: z.number().int().min(1).max(10_000),
              etag: z.string().min(1).max(512),
            }),
          )
          .max(10_000)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await completeMultipartBlobUpload(requireDb(), blobStore(), {
          userId: ctx.session.user.id,
          workspaceId: input.workspaceId,
          nodeId: input.nodeId,
          name: input.name,
          versionName: input.versionName,
          contentType: input.contentType ?? null,
          sha256: input.sha256,
          sizeBytes: input.sizeBytes,
          maxBytes: multipartMaxBytes(),
          quotaBytes: workspaceQuotaBytes(),
          requestId: ctx.requestId ?? null,
          uploadId: input.uploadId ?? null,
          parts: input.parts,
        });
      } catch (error) {
        if (error instanceof BlobUploadError) {
          throw new TRPCError({ code: error.code, message: error.message });
        }
        throw error;
      }
    }),

  multipartAbort: protectedProcedure
    .input(
      z.object({
        workspaceId: z.string().uuid(),
        sha256: z.string().refine(isSha256, 'sha256 must be lowercase sha256 hex'),
        uploadId: z.string().min(1).max(1024),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await abortMultipartBlobUpload(requireDb(), blobStore(), {
          userId: ctx.session.user.id,
          workspaceId: input.workspaceId,
          sha256: input.sha256,
          uploadId: input.uploadId,
        });
      } catch (error) {
        if (error instanceof BlobUploadError) {
          throw new TRPCError({ code: error.code, message: error.message });
        }
        throw error;
      }
    }),

  versions: protectedProcedure
    .input(
      z.object({
        workspaceId: z.string().uuid(),
        nodeId: z.string().uuid(),
        cursor: z.string().min(1).max(512).optional(),
        limit: z.number().int().min(1).max(200).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      await requireNodeReadAccess(db, {
        workspaceId: input.workspaceId,
        nodeId: input.nodeId,
        userId: ctx.session.user.id,
      });
      // Keyset pagination on version_no asc (database.md §22).
      const limit = input.limit ?? 50;
      const cursor = requireTupleCursor(input.cursor);
      const rows = await db
        .select({
          versionNo: fileVersions.versionNo,
          name: fileVersions.name,
          sha256: fileVersions.blobSha,
          sizeBytes: blobs.sizeBytes,
          contentType: blobs.contentType,
          createdBy: fileVersions.createdBy,
          createdAt: fileVersions.createdAt,
        })
        .from(fileVersions)
        .innerJoin(blobs, eq(blobs.sha256, fileVersions.blobSha))
        .where(
          and(
            eq(fileVersions.workspaceId, input.workspaceId),
            eq(fileVersions.nodeId, input.nodeId),
            cursor ? gt(fileVersions.versionNo, Number(cursor.key)) : undefined,
          ),
        )
        .orderBy(asc(fileVersions.versionNo))
        .limit(limit + 1);
      return keysetPage(
        rows,
        limit,
        (row) => ({ key: String(row.versionNo), id: String(row.versionNo) }),
        encodeTupleCursor,
      );
    }),

  download: protectedProcedure
    .input(
      z.object({
        workspaceId: z.string().uuid(),
        nodeId: z.string().uuid(),
        versionNo: z.number().int().min(1).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      await requireNodeReadAccess(db, {
        workspaceId: input.workspaceId,
        nodeId: input.nodeId,
        userId: ctx.session.user.id,
      });
      const conditions = [
        eq(fileVersions.workspaceId, input.workspaceId),
        eq(fileVersions.nodeId, input.nodeId),
      ];
      if (input.versionNo !== undefined) {
        conditions.push(eq(fileVersions.versionNo, input.versionNo));
      }
      const [chosen] = await db
        .select({
          versionNo: fileVersions.versionNo,
          sha256: fileVersions.blobSha,
          sizeBytes: blobs.sizeBytes,
          contentType: blobs.contentType,
        })
        .from(fileVersions)
        .innerJoin(blobs, eq(blobs.sha256, fileVersions.blobSha))
        .where(and(...conditions))
        .orderBy(desc(fileVersions.versionNo))
        .limit(1);
      if (!chosen) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Blob version not found' });
      }
      if (chosen.sizeBytes > MAX_BLOB_BYTES) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Blob exceeds 10 MB' });
      }
      const bytes = await blobStore().get(chosen.sha256);
      return {
        ...chosen,
        dataBase64: Buffer.from(bytes).toString('base64'),
      };
    }),
});
