import { blobs } from '@dockflow/client/db/blob-schema';
import { workspaces } from '@dockflow/client/db/workspace-schema';
import { eq } from 'drizzle-orm';
import { writeAuditAndOutbox } from '../audit-outbox';
import { exportWorkspaceData } from '../workspace-data';
import { collectExportObjects } from '../workspace-export-objects';
import { setRlsUserId } from '../workspace-rls';
import { jobPayloadOptionalInt, jobPayloadUuid, jobRequestingUserId } from './job-payload';
import { JOB_KINDS, type JobHandler } from './job-types';
import { loadJobWorkspace } from './load-job-workspace';

/**
 * Async per-workspace export (database.md §2): the same registry,
 * redaction and truncation flags as the synchronous
 * `workspaces.exportData`, run by the worker for large workspaces.
 * The artefact is a content-addressed blob (JSON dump + blob
 * manifest + the referenced object bytes embedded base64 under
 * explicit caps, omissions named per object); its sha, size,
 * truncation and object counts land in the audit
 * trail and outbox event, which is how the requester finds it.
 *
 * Authorization is re-checked at execution: the requesting user
 * must still be workspace owner, under their RLS principal, or the
 * job throws and dead-letters visibly. A workspace erased while
 * the job queued completes as a no-op — erasure won, there is
 * nothing left to disclose. Re-running after a crash produces a
 * fresh artefact and audit row; enqueue dedupe keeps one active
 * export per workspace.
 */
export const workspaceExportHandler: JobHandler = {
  kind: JOB_KINDS.workspaceExport,
  handle: async (job, context) => {
    const workspaceId = jobPayloadUuid(job, 'workspaceId', job.workspaceId);
    const userId = jobRequestingUserId(job);
    const rowCapPerTable = jobPayloadOptionalInt(job, 'rowCapPerTable');
    const exported = await context.db.transaction(async (tx) => {
      await setRlsUserId(tx, userId);
      const workspace = await loadJobWorkspace(tx, workspaceId, userId);
      if (!workspace) return null;
      if (workspace.role !== 'owner') {
        throw new Error(
          `workspace export job ${job.id}: requesting user is no longer workspace owner`,
        );
      }
      return exportWorkspaceData(tx, workspaceId, rowCapPerTable ?? 5000);
    });
    if (!exported) return;
    const objectBytes = await collectExportObjects(context.blobStore, exported.blobs);
    const artefact = { ...exported, objects: objectBytes.objects };
    const bytes = new TextEncoder().encode(JSON.stringify(artefact));
    const put = await context.blobStore.put(bytes);
    const truncated =
      exported.blobsTruncated ||
      objectBytes.omitted > 0 ||
      Object.values(exported.tables).some((table) => table.truncated);
    await context.db.transaction(async (tx) => {
      await setRlsUserId(tx, userId);
      await tx
        .insert(blobs)
        .values({
          sha256: put.sha256,
          sizeBytes: put.sizeBytes,
          contentType: 'application/json',
          storageKey: put.storageKey,
        })
        .onConflictDoNothing({ target: blobs.sha256 });
      // The workspace may have been erased while the artefact was
      // written; keying the audit row to a gone workspace would
      // FK-fail, so it attaches only when the workspace still
      // exists — entityId carries the identity either way.
      const [stillThere] = await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1);
      await writeAuditAndOutbox(tx, {
        userId,
        actorType: 'system',
        actorId: `job:${job.id}`,
        workspaceId: stillThere ? workspaceId : null,
        action: 'workspace.exported',
        entityType: 'workspace',
        entityId: workspaceId,
        metadata: {
          jobId: job.id,
          blobSha: put.sha256,
          sizeBytes: put.sizeBytes,
          tables: Object.keys(exported.tables).length,
          truncated,
          objectsIncluded: objectBytes.included,
          objectsOmitted: objectBytes.omitted,
          objectsPresigned: objectBytes.presigned,
          objectBytesIncluded: objectBytes.includedBytes,
        },
        requestId: job.requestId,
        topic: 'workspace.member.changed',
        payload: {
          workspaceId,
          change: 'exported',
          jobId: job.id,
          blobSha: put.sha256,
          sizeBytes: put.sizeBytes,
          truncated,
          objectsIncluded: objectBytes.included,
          objectsOmitted: objectBytes.omitted,
          objectsPresigned: objectBytes.presigned,
        },
      });
    });
  },
};
