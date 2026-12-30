import { blobs, mediaDerivatives } from '@dockflow/client/db/blob-schema';
import { nodes } from '@dockflow/client/db/nodes-schema';
import { workspaces } from '@dockflow/client/db/workspace-schema';
import { and, eq } from 'drizzle-orm';
import { isSha256 } from '../blob-store';
import { jobPayloadOptionalInt, jobPayloadString, jobPayloadUuid } from './job-payload';
import { JOB_KINDS, type JobHandler } from './job-types';

/**
 * One derivative recipe family (thumbnail, waveform, proxy, …):
 * source bytes in, derivative bytes out. Producers register by
 * `derivativeKind`; a kind with no producer dead-letters visibly
 * instead of completing without producing anything. The producer
 * owns recipe-version semantics and throws on a version it does
 * not implement.
 */
export interface DerivativeProducer {
  derivativeKind: string;
  produce: (input: {
    sourceBytes: Uint8Array;
    sourceSha: string;
    recipeVersion: number;
  }) => Promise<{
    bytes: Uint8Array;
    contentType: string;
    metadata?: Record<string, unknown>;
    /**
     * Companion blobs the derivative references (HLS segments):
     * catalogued in the same transaction; `metadata.segments`
     * ({name, sha256, sizeBytes}) is their GC/export/quota reference.
     */
    extraBlobs?: readonly { name: string; bytes: Uint8Array; contentType: string }[];
  }>;
}

/**
 * Media derivative handler (database.md §1/§9): regenerable bytes
 * as blobs, catalogued in `media_derivatives` under the
 * (node, kind, recipe) unique — that unique plus the enqueue
 * dedupe key makes execution idempotent. An existing derivative
 * row for the same source sha, an erased workspace, or a purged
 * node completes as a no-op; a row left by an older version of
 * the node is replaced in place, so derivatives always describe
 * the latest uploaded source. A missing/corrupt source blob or
 * unregistered producer
 * throws and dead-letters with the reason. No audit row: the
 * derivative row is the record, and the bytes are regenerable
 * from the source by construction.
 */
export function createMediaDerivativeHandler(producers: readonly DerivativeProducer[]): JobHandler {
  const byKind = new Map<string, DerivativeProducer>();
  for (const producer of producers) {
    if (!producer.derivativeKind.trim()) {
      throw new Error('media derivative: producer kind must not be empty');
    }
    if (byKind.has(producer.derivativeKind)) {
      throw new Error(`media derivative: duplicate producer for ${producer.derivativeKind}`);
    }
    byKind.set(producer.derivativeKind, producer);
  }
  return {
    kind: JOB_KINDS.mediaDerivative,
    handle: async (job, context) => {
      const nodeId = jobPayloadUuid(job, 'nodeId');
      const workspaceId = jobPayloadUuid(job, 'workspaceId', job.workspaceId);
      const sourceSha = jobPayloadString(job, 'sourceSha');
      if (!isSha256(sourceSha)) {
        throw new Error(`job ${job.id} (${job.kind}): payload.sourceSha must be sha256 hex`);
      }
      const derivativeKind = jobPayloadString(job, 'derivativeKind');
      const recipeVersion = jobPayloadOptionalInt(job, 'recipeVersion') ?? 1;
      if (recipeVersion < 1) {
        throw new Error(`job ${job.id} (${job.kind}): payload.recipeVersion must be >= 1`);
      }
      const [existing] = await context.db
        .select({ id: mediaDerivatives.id, metadata: mediaDerivatives.metadata })
        .from(mediaDerivatives)
        .where(
          and(
            eq(mediaDerivatives.nodeId, nodeId),
            eq(mediaDerivatives.kind, derivativeKind),
            eq(mediaDerivatives.recipeVersion, recipeVersion),
          ),
        )
        .limit(1);
      const existingSourceSha = (existing?.metadata as Record<string, unknown> | null)?.sourceSha;
      if (existing && existingSourceSha === sourceSha) return;
      const [workspace] = await context.db
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1);
      if (!workspace) return;
      const [node] = await context.db
        .select({ id: nodes.id })
        .from(nodes)
        .where(eq(nodes.id, nodeId))
        .limit(1);
      if (!node) return;
      const producer = byKind.get(derivativeKind);
      if (!producer) {
        throw new Error(`media derivative: no producer registered for kind ${derivativeKind}`);
      }
      const sourceBytes = await context.blobStore.get(sourceSha);
      const produced = await producer.produce({ sourceBytes, sourceSha, recipeVersion });
      const put = await context.blobStore.put(produced.bytes);
      const extraPuts: {
        name: string;
        sha256: string;
        sizeBytes: number;
        storageKey: string;
        contentType: string;
      }[] = [];
      for (const extra of produced.extraBlobs ?? []) {
        const extraPut = await context.blobStore.put(extra.bytes);
        extraPuts.push({ name: extra.name, contentType: extra.contentType, ...extraPut });
      }
      await context.db.transaction(async (tx) => {
        await tx
          .insert(blobs)
          .values({
            sha256: put.sha256,
            sizeBytes: put.sizeBytes,
            contentType: produced.contentType,
            storageKey: put.storageKey,
          })
          .onConflictDoNothing({ target: blobs.sha256 });
        for (const extra of extraPuts) {
          await tx
            .insert(blobs)
            .values({
              sha256: extra.sha256,
              sizeBytes: extra.sizeBytes,
              contentType: extra.contentType,
              storageKey: extra.storageKey,
            })
            .onConflictDoNothing({ target: blobs.sha256 });
        }
        await tx
          .insert(mediaDerivatives)
          .values({
            nodeId,
            workspaceId,
            kind: derivativeKind,
            blobSha: put.sha256,
            recipeVersion,
            metadata: { sourceSha, ...(produced.metadata ?? {}) },
          })
          .onConflictDoUpdate({
            target: [
              mediaDerivatives.nodeId,
              mediaDerivatives.kind,
              mediaDerivatives.recipeVersion,
            ],
            set: {
              workspaceId,
              blobSha: put.sha256,
              metadata: { sourceSha, ...(produced.metadata ?? {}) },
            },
          });
      });
    },
  };
}
