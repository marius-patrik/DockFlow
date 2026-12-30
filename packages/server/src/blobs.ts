import { blobs, fileVersions, workspaceMembers } from '@dockflow/client/db/schema';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { isSha256, LocalBlobStore } from './blob-store';
import { BlobUploadError, uploadBlob } from './blob-upload';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Blob upload/download procedures (DB-8, issue #323): workspace
 * members upload bytes (base64, capped before decode like file
 * uploads) into the content-addressed store; every upload versions a
 * node and audits. Downloads resolve through `file_versions`, so
 * membership of the version's workspace is the read gate — knowing a
 * sha256 alone never grants bytes.
 */

const MAX_BLOB_BYTES = 10 * 1024 * 1024;

let store: LocalBlobStore | undefined;
function blobStore(): LocalBlobStore {
  store ??= new LocalBlobStore();
  return store;
}

function workspaceQuotaBytes(): number | null {
  const raw = process.env.DOCKFLOW_WORKSPACE_QUOTA_BYTES;
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

async function requireMembership(workspaceId: string, userId: string): Promise<void> {
  const db = requireDb();
  const [membership] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
    .limit(1);
  if (!membership) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Workspace membership required' });
  }
}

export const blobsRouter = t.router({
  upload: protectedProcedure
    .input(
      z.object({
        workspaceId: z.string().uuid(),
        nodeId: z.string().uuid().optional(),
        name: z.string().min(1).max(255).optional(),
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

  versions: protectedProcedure
    .input(z.object({ workspaceId: z.string().uuid(), nodeId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await requireMembership(input.workspaceId, ctx.session.user.id);
      const db = requireDb();
      return db
        .select({
          versionNo: fileVersions.versionNo,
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
          ),
        )
        .orderBy(asc(fileVersions.versionNo));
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
      await requireMembership(input.workspaceId, ctx.session.user.id);
      const db = requireDb();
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
