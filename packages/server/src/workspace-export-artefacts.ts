import { isSha256 } from './blob-store';

/**
 * Export-artefact discovery (database.md §2/§9): the async export
 * job records its artefact sha in the `workspace.exported` audit
 * row; these helpers turn those audit rows into the owner-facing
 * artefact list and decide whether a sha may be downloaded for a
 * workspace. Knowing a sha alone never grants bytes — the audit
 * row must tie that exact sha to that exact workspace, and the
 * caller re-checks current owner role before serving.
 */

export interface ExportArtefact {
  sha256: string;
  sizeBytes: number;
  jobId: number | null;
  truncated: boolean;
  objectsIncluded: number | null;
  objectsOmitted: number | null;
  createdAt: Date;
}

interface ArtefactAuditRow {
  metadata: unknown;
  createdAt: Date;
}

function intOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** Artefacts from `workspace.exported` audit rows, newest first, deduped by sha. */
export function exportArtefactsFromAudit(rows: readonly ArtefactAuditRow[]): ExportArtefact[] {
  const seen = new Set<string>();
  const artefacts: ExportArtefact[] = [];
  for (const row of rows) {
    const metadata = (row.metadata ?? {}) as Record<string, unknown>;
    const sha256 = typeof metadata.blobSha === 'string' ? metadata.blobSha : '';
    if (!isSha256(sha256) || seen.has(sha256)) continue;
    seen.add(sha256);
    artefacts.push({
      sha256,
      sizeBytes: intOrNull(metadata.sizeBytes) ?? 0,
      jobId: intOrNull(metadata.jobId),
      truncated: metadata.truncated === true,
      objectsIncluded: intOrNull(metadata.objectsIncluded),
      objectsOmitted: intOrNull(metadata.objectsOmitted),
      createdAt: row.createdAt,
    });
  }
  return artefacts;
}

/**
 * Download cap for one artefact over tRPC (base64), server
 * configuration like the object caps: `DOCKFLOW_EXPORT_ARTEFACT_MAX_BYTES`,
 * default 16 MiB, invalid values fall back to the default.
 */
export function exportArtefactMaxBytes(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.DOCKFLOW_EXPORT_ARTEFACT_MAX_BYTES;
  if (raw === undefined || raw.trim() === '') return 16 * 1024 * 1024;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 16 * 1024 * 1024;
}
