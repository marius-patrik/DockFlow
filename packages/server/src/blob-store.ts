import { createHash, randomUUID } from 'node:crypto';
import { copyFile, link, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * BlobStore (DB-8, database-contracts §10): bytes outside Postgres,
 * content-addressed by SHA-256. This is the local-filesystem
 * implementation (`data/blobs/aa/bb/<sha256>`, the embedded/dev
 * default generalizing `data/music/objects`); an S3-compatible
 * implementation sits behind the same interface when serving beyond
 * one host (contracts D1). Postgres rows (`packages/server/src/db/blob-schema.ts`)
 * are the catalogue; this module only moves bytes.
 *
 * Fail-closed: every key is validated as a lowercase SHA-256 hex
 * digest before it touches a path, `put` writes via a temp file +
 * rename so a crash never leaves a truncated object at its final
 * key, and `get` re-verifies the digest so corruption surfaces as an
 * error instead of silently serving wrong bytes.
 */

export interface BlobPutResult {
  sha256: string;
  sizeBytes: number;
  storageKey: string;
  /** True when the object already existed (dedup hit, no write). */
  deduped: boolean;
}

export interface BlobHead {
  sha256: string;
  sizeBytes: number;
  storageKey: string;
}

export interface BlobPresignedGet {
  url: string;
  /** ISO instant the URL stops working. */
  expiresAt: string;
}

export interface BlobMultipartPart {
  partNumber: number;
  etag: string;
}

export interface BlobMultipartUpload {
  uploadId: string;
  sha256: string;
  storageKey: string;
}

export interface BlobMultipartListing {
  uploadId: string;
  /** Content digest parsed from the object key; null for foreign keys. */
  sha256: string | null;
  storageKey: string;
  initiatedAt: Date | null;
}

export interface BlobStore {
  put(bytes: Uint8Array): Promise<BlobPutResult>;
  /** Register an existing file's bytes (stream-hashed, deduped). */
  putFile(sourcePath: string): Promise<BlobPutResult>;
  get(sha256: string): Promise<Uint8Array>;
  head(sha256: string): Promise<BlobHead | null>;
  delete(sha256: string): Promise<boolean>;
  /**
   * Short-lived direct-transfer URL for one object, when the store
   * is object storage (S3/R2/MinIO, `s3-blob-store.ts`). The local
   * filesystem store has no URL to give and omits this; callers fall
   * back to capped in-band bytes. Knowing the URL is the grant, so
   * minting stays behind the same owner/membership checks as `get`.
   */
  presignGet?(sha256: string): Promise<BlobPresignedGet>;
  /**
   * Presigned multipart direct-to-bucket upload (database.md §9,
   * row 27), object stores only: the server initiates, the browser
   * PUTs parts straight to the bucket via presigned URLs, the server
   * completes and verifies hash/size before any catalogue row. The
   * local filesystem store omits these; callers fall back to the
   * capped in-band upload.
   */
  createMultipartUpload?(sha256: string, contentType?: string | null): Promise<BlobMultipartUpload>;
  presignUploadPart?(
    sha256: string,
    uploadId: string,
    partNumber: number,
  ): Promise<BlobPresignedGet>;
  completeMultipartUpload?(
    sha256: string,
    uploadId: string,
    parts: readonly BlobMultipartPart[],
  ): Promise<void>;
  abortMultipartUpload?(sha256: string, uploadId: string): Promise<void>;
  /** Incomplete multipart uploads, for the abort lifecycle sweep. */
  listMultipartUploads?(): Promise<BlobMultipartListing[]>;
  /**
   * Streaming digest+size of a stored object (null when absent), so
   * multipart completion verifies the declared hash without loading
   * the object into memory.
   */
  hashObject?(sha256: string): Promise<{ sha256: string; sizeBytes: number } | null>;
}

const SHA256_RE = /^[0-9a-f]{64}$/;

export function isSha256(value: string): boolean {
  return SHA256_RE.test(value);
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Store-relative key for a digest: two-level fan-out, then the digest. */
export function blobStorageKey(sha256: string): string {
  if (!isSha256(sha256)) throw new Error(`invalid blob sha256: ${sha256}`);
  return `${sha256.slice(0, 2)}/${sha256.slice(2, 4)}/${sha256}`;
}

export function defaultBlobDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DOCKFLOW_BLOB_DIR) return env.DOCKFLOW_BLOB_DIR;
  return path.resolve(import.meta.dir, '..', '..', '..', 'data', 'blobs');
}

export class LocalBlobStore implements BlobStore {
  readonly #root: string;

  constructor(root: string = defaultBlobDir()) {
    if (!root) throw new Error('blob store root must be non-empty');
    this.#root = root;
  }

  #pathFor(sha256: string): string {
    return path.join(this.#root, ...blobStorageKey(sha256).split('/'));
  }

  async put(bytes: Uint8Array): Promise<BlobPutResult> {
    const sha256 = sha256Hex(bytes);
    const storageKey = blobStorageKey(sha256);
    const target = this.#pathFor(sha256);
    const existing = await this.head(sha256);
    if (existing) {
      if (existing.sizeBytes !== bytes.byteLength) {
        throw new Error(
          `blob ${sha256} exists with size ${existing.sizeBytes}, refusing overwrite with ${bytes.byteLength}`,
        );
      }
      return { sha256, sizeBytes: bytes.byteLength, storageKey, deduped: true };
    }
    await mkdir(path.dirname(target), { recursive: true });
    const tmp = `${target}.tmp-${randomUUID()}`;
    try {
      await writeFile(tmp, bytes);
      await rename(tmp, target);
    } catch (error) {
      await rm(tmp, { force: true });
      throw error;
    }
    return { sha256, sizeBytes: bytes.byteLength, storageKey, deduped: false };
  }

  /**
   * Register an existing file's bytes without loading them into memory
   * (music/video registration, #323): stream-hash the source, then
   * hardlink it into the content-addressed layout — same filesystem
   * means no second copy of the bytes; cross-device falls back to a
   * copy via temp + rename. The source path stays untouched (expand
   * step: `location`/`path` remain the read paths). An existing object
   * with a different size is corruption and refuses, like `put`.
   */
  async putFile(sourcePath: string): Promise<BlobPutResult> {
    const hash = createHash('sha256');
    let sizeBytes = 0;
    for await (const chunk of Bun.file(sourcePath).stream()) {
      hash.update(chunk);
      sizeBytes += chunk.byteLength;
    }
    const sha256 = hash.digest('hex');
    const storageKey = blobStorageKey(sha256);
    const target = this.#pathFor(sha256);
    const existing = await this.head(sha256);
    if (existing) {
      if (existing.sizeBytes !== sizeBytes) {
        throw new Error(
          `blob ${sha256} exists with size ${existing.sizeBytes}, refusing registration of ${sizeBytes}`,
        );
      }
      return { sha256, sizeBytes, storageKey, deduped: true };
    }
    await mkdir(path.dirname(target), { recursive: true });
    try {
      await link(sourcePath, target);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'EEXIST') {
        return { sha256, sizeBytes, storageKey, deduped: true };
      }
      if (code !== 'EXDEV' && code !== 'EPERM' && code !== 'EOPNOTSUPP') throw error;
      const tmp = `${target}.tmp-${randomUUID()}`;
      try {
        await copyFile(sourcePath, tmp);
        await rename(tmp, target);
      } catch (copyError) {
        await rm(tmp, { force: true });
        throw copyError;
      }
    }
    return { sha256, sizeBytes, storageKey, deduped: false };
  }

  async get(sha256: string): Promise<Uint8Array> {
    const bytes = await readFile(this.#pathFor(sha256));
    const actual = sha256Hex(bytes);
    if (actual !== sha256) {
      throw new Error(`blob ${sha256} is corrupt: stored bytes hash to ${actual}`);
    }
    return bytes;
  }

  async head(sha256: string): Promise<BlobHead | null> {
    try {
      const info = await stat(this.#pathFor(sha256));
      return { sha256, sizeBytes: info.size, storageKey: blobStorageKey(sha256) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async hashObject(sha256: string): Promise<{ sha256: string; sizeBytes: number } | null> {
    const target = this.#pathFor(sha256);
    try {
      await stat(target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    const hash = createHash('sha256');
    let sizeBytes = 0;
    for await (const chunk of Bun.file(target).stream()) {
      hash.update(chunk);
      sizeBytes += chunk.byteLength;
    }
    return { sha256: hash.digest('hex'), sizeBytes };
  }

  async delete(sha256: string): Promise<boolean> {
    try {
      await rm(this.#pathFor(sha256));
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  }
}

/**
 * Quota gate for the upload reserve step (contracts §10): logical
 * size is charged per file version, dedup savings stay platform-side.
 * A null quota means unlimited. Throws before any bytes move.
 */
export function assertWithinQuota(input: {
  usedBytes: number;
  addBytes: number;
  quotaBytes: number | null;
}): void {
  const { usedBytes, addBytes, quotaBytes } = input;
  if (!Number.isSafeInteger(usedBytes) || usedBytes < 0) {
    throw new Error(`invalid usedBytes: ${usedBytes}`);
  }
  if (!Number.isSafeInteger(addBytes) || addBytes < 0) {
    throw new Error(`invalid addBytes: ${addBytes}`);
  }
  if (quotaBytes === null) return;
  if (!Number.isSafeInteger(quotaBytes) || quotaBytes < 0) {
    throw new Error(`invalid quotaBytes: ${quotaBytes}`);
  }
  if (usedBytes + addBytes > quotaBytes) {
    throw new Error(
      `storage quota exceeded: ${usedBytes} used + ${addBytes} new > ${quotaBytes} quota`,
    );
  }
}

export interface BlobCatalogueEntry {
  sha256: string;
  createdAt: Date;
}

/** Default GC grace period (contracts §10): dangling is cheap, missing is broken. */
export const BLOB_GC_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * GC selection: catalogue blobs with zero references (derived
 * refcount — file_versions + media_derivatives + node_versions
 * snapshots) whose grace period has elapsed. Pure selection; the GC
 * job deletes store bytes and catalogue rows for exactly these.
 */
export function blobGcCandidates(input: {
  catalogue: readonly BlobCatalogueEntry[];
  referencedShas: ReadonlySet<string>;
  now: Date;
  graceMs?: number;
}): string[] {
  const graceMs = input.graceMs ?? BLOB_GC_GRACE_MS;
  if (!Number.isFinite(graceMs) || graceMs < 0) throw new Error(`invalid graceMs: ${graceMs}`);
  const cutoff = input.now.getTime() - graceMs;
  return input.catalogue
    .filter((entry) => !input.referencedShas.has(entry.sha256))
    .filter((entry) => entry.createdAt.getTime() <= cutoff)
    .map((entry) => entry.sha256)
    .sort();
}
