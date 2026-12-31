// biome-ignore-all lint/style/useNamingConvention: manifest rows carry SQL column names
import type { BlobStore } from './blob-store';
import { isSha256 } from './is-sha256';

/**
 * Object bytes for the async workspace-export artefact (database.md
 * §2/§9): the synchronous export carries the object-store manifest
 * (sha, size, content type, storage key, fan-out prefix); the
 * background artefact additionally embeds the referenced object
 * bytes themselves, base64, under explicit caps so a workspace with
 * large media still produces a bounded, honest artefact. Every
 * manifest entry appears exactly once in `objects`: bytes present,
 * or `dataBase64: null` with the omission reason (`too-large` per
 * object, `total-cap` once the artefact budget is spent, `missing`
 * when the catalogue row's bytes are absent from the store). A
 * corrupt object (digest mismatch on read) throws — the export job
 * dead-letters visibly instead of shipping wrong bytes.
 *
 * Caps are server configuration (env, like the workspace quota):
 * `DOCKFLOW_EXPORT_OBJECT_MAX_BYTES` per object and
 * `DOCKFLOW_EXPORT_OBJECTS_TOTAL_MAX_BYTES` per artefact. Invalid
 * values fall back to the defaults; 0 disables byte embedding.
 */

export interface ExportObjectCaps {
  perObjectMaxBytes: number;
  totalMaxBytes: number;
}

export const DEFAULT_EXPORT_OBJECT_CAPS: ExportObjectCaps = {
  perObjectMaxBytes: 4 * 1024 * 1024,
  totalMaxBytes: 8 * 1024 * 1024,
};

function capFromEnv(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

export function exportObjectCaps(env: NodeJS.ProcessEnv = process.env): ExportObjectCaps {
  return {
    perObjectMaxBytes: capFromEnv(
      env.DOCKFLOW_EXPORT_OBJECT_MAX_BYTES,
      DEFAULT_EXPORT_OBJECT_CAPS.perObjectMaxBytes,
    ),
    totalMaxBytes: capFromEnv(
      env.DOCKFLOW_EXPORT_OBJECTS_TOTAL_MAX_BYTES,
      DEFAULT_EXPORT_OBJECT_CAPS.totalMaxBytes,
    ),
  };
}

/** Fan-out prefix of a storage key: `aa/bb/` for `aa/bb/<sha256>`. */
export function exportObjectPrefix(storageKey: string): string {
  const slash = storageKey.lastIndexOf('/');
  return slash >= 0 ? storageKey.slice(0, slash + 1) : '';
}

export type ExportObjectOmission = 'too-large' | 'total-cap' | 'missing';

export interface ExportObjectEntry {
  sha256: string;
  sizeBytes: number;
  contentType: string | null;
  storageKey: string;
  objectPrefix: string;
  dataBase64: string | null;
  omittedReason: ExportObjectOmission | null;
  /** Direct-transfer URL for size-omitted objects on object storage. */
  presignedUrl: string | null;
  presignedExpiresAt: string | null;
}

export interface ExportObjectsSummary {
  objects: ExportObjectEntry[];
  /** Objects whose bytes are embedded. */
  included: number;
  /** Objects listed without bytes (see each entry's reason). */
  omitted: number;
  /** Sum of embedded byte lengths (before base64 inflation). */
  includedBytes: number;
  /** Size-omitted objects carrying a presigned direct-transfer URL. */
  presigned: number;
}

function manifestEntry(
  row: Record<string, unknown>,
): Omit<ExportObjectEntry, 'dataBase64' | 'omittedReason' | 'presignedUrl' | 'presignedExpiresAt'> {
  const sha256 = String(row.sha256 ?? '');
  if (!isSha256(sha256)) throw new Error(`export manifest carries invalid sha256: ${sha256}`);
  const storageKey = String(row.storage_key ?? '');
  return {
    sha256,
    sizeBytes: Number(row.size_bytes ?? 0),
    contentType: typeof row.content_type === 'string' ? row.content_type : null,
    storageKey,
    objectPrefix:
      typeof row.object_prefix === 'string' && row.object_prefix
        ? row.object_prefix
        : exportObjectPrefix(storageKey),
  };
}

/**
 * Embed referenced object bytes from the store into the artefact,
 * in manifest (sha) order so the result is deterministic. The
 * catalogue size decides caps before any read; the store re-verifies
 * each digest on `get`, and a size disagreement between catalogue
 * and store throws rather than embedding mislabelled bytes.
 */
export async function collectExportObjects(
  store: BlobStore,
  manifest: readonly Record<string, unknown>[],
  caps: ExportObjectCaps = exportObjectCaps(),
): Promise<ExportObjectsSummary> {
  const objects: ExportObjectEntry[] = [];
  let includedBytes = 0;
  for (const row of manifest) {
    const entry = manifestEntry(row);
    const omit = async (omittedReason: ExportObjectOmission): Promise<ExportObjectEntry> => {
      // Size omissions presign when the store can: the artefact is
      // owner-only and short-lived URLs keep past-cap bytes
      // downloadable. `missing` never presigns — no bytes to grant.
      const presigned =
        omittedReason !== 'missing' && store.presignGet
          ? await store.presignGet(entry.sha256)
          : null;
      return {
        ...entry,
        dataBase64: null,
        omittedReason,
        presignedUrl: presigned?.url ?? null,
        presignedExpiresAt: presigned?.expiresAt ?? null,
      };
    };
    if (entry.sizeBytes > caps.perObjectMaxBytes) {
      objects.push(await omit('too-large'));
      continue;
    }
    if (includedBytes + entry.sizeBytes > caps.totalMaxBytes) {
      objects.push(await omit('total-cap'));
      continue;
    }
    const head = await store.head(entry.sha256);
    if (!head) {
      objects.push(await omit('missing'));
      continue;
    }
    if (head.sizeBytes !== entry.sizeBytes) {
      throw new Error(
        `export object ${entry.sha256}: catalogue size ${entry.sizeBytes} != store size ${head.sizeBytes}`,
      );
    }
    const bytes = await store.get(entry.sha256);
    includedBytes += bytes.byteLength;
    objects.push({
      ...entry,
      dataBase64: Buffer.from(bytes).toString('base64'),
      omittedReason: null,
      presignedUrl: null,
      presignedExpiresAt: null,
    });
  }
  const included = objects.filter((object) => object.dataBase64 !== null).length;
  const presigned = objects.filter((object) => object.presignedUrl !== null).length;
  return { objects, included, omitted: objects.length - included, includedBytes, presigned };
}
