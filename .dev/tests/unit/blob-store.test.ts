import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assertWithinQuota } from '../../../packages/server/src/assert-within-quota';
import { blobGcCandidates } from '../../../packages/server/src/blob-gc-candidates';
import { blobStorageKey } from '../../../packages/server/src/blob-storage-key';
import { LocalBlobStore } from '../../../packages/server/src/blob-store';
import { isSha256 } from '../../../packages/server/src/is-sha256';
import { sha256Hex } from '../../../packages/server/src/sha256-hex';
import { auditDbSources } from '../../scripts/db-audit';

describe('blob store (DB-8)', () => {
  let root: string;
  let store: LocalBlobStore;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'dockflow-blobs-'));
    store = new LocalBlobStore(root);
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  test('put/get round-trips and dedups identical bytes', async () => {
    const bytes = new TextEncoder().encode('hello blobs');
    const first = await store.put(bytes);
    expect(first.sha256).toBe(sha256Hex(bytes));
    expect(first.sizeBytes).toBe(bytes.byteLength);
    expect(first.storageKey).toBe(blobStorageKey(first.sha256));
    expect(first.deduped).toBe(false);

    const second = await store.put(bytes);
    expect(second.deduped).toBe(true);
    expect(second.sha256).toBe(first.sha256);

    expect(new TextDecoder().decode(await store.get(first.sha256))).toBe('hello blobs');
    expect(await store.head(first.sha256)).toEqual({
      sha256: first.sha256,
      sizeBytes: bytes.byteLength,
      storageKey: first.storageKey,
    });
  });

  test('head/delete report absence; delete removes the object', async () => {
    const missing = sha256Hex(new TextEncoder().encode('never stored'));
    expect(await store.head(missing)).toBeNull();
    expect(await store.delete(missing)).toBe(false);

    const { sha256 } = await store.put(new TextEncoder().encode('gone soon'));
    expect(await store.delete(sha256)).toBe(true);
    expect(await store.head(sha256)).toBeNull();
  });

  test('get fails closed on corrupt stored bytes', async () => {
    const { sha256, storageKey } = await store.put(new TextEncoder().encode('original'));
    await writeFile(path.join(root, ...storageKey.split('/')), 'tampered!');
    await expect(store.get(sha256)).rejects.toThrow('corrupt');
    // Sanity: the tamper really is what is on disk.
    expect(await readFile(path.join(root, ...storageKey.split('/')), 'utf8')).toBe('tampered!');
  });

  test('invalid digests never reach a path', async () => {
    expect(isSha256('a'.repeat(64))).toBe(true);
    expect(isSha256('../etc/passwd')).toBe(false);
    expect(() => blobStorageKey('../../escape')).toThrow('invalid blob sha256');
    await expect(store.get('not-a-digest')).rejects.toThrow('invalid blob sha256');
    await expect(store.delete('A'.repeat(64))).rejects.toThrow('invalid blob sha256');
  });

  test('quota gate: logical charge, null is unlimited, invalid fails closed', () => {
    expect(() => assertWithinQuota({ usedBytes: 90, addBytes: 10, quotaBytes: 100 })).not.toThrow();
    expect(() => assertWithinQuota({ usedBytes: 90, addBytes: 11, quotaBytes: 100 })).toThrow(
      'quota exceeded',
    );
    expect(() =>
      assertWithinQuota({ usedBytes: 10 ** 12, addBytes: 10 ** 12, quotaBytes: null }),
    ).not.toThrow();
    expect(() => assertWithinQuota({ usedBytes: -1, addBytes: 0, quotaBytes: 100 })).toThrow(
      'invalid usedBytes',
    );
  });

  test('GC candidates: zero references past the grace period only', () => {
    const now = new Date('2026-12-28T00:00:00Z');
    const old = new Date('2026-12-01T00:00:00Z');
    const recent = new Date('2026-12-27T00:00:00Z');
    const a = 'a'.repeat(64);
    const b = 'b'.repeat(64);
    const c = 'c'.repeat(64);
    const candidates = blobGcCandidates({
      catalogue: [
        { sha256: a, createdAt: old },
        { sha256: b, createdAt: old },
        { sha256: c, createdAt: recent },
      ],
      referencedShas: new Set([b]),
      now,
    });
    expect(candidates).toEqual([a]);
  });

  test('blob schema passes db-audit scoping (global blobs, scoped references)', async () => {
    const src = await readFile(
      path.resolve(
        import.meta.dir,
        '..',
        '..',
        '..',
        'packages',
        'server',
        'src',
        'db',
        'blob-schema.ts',
      ),
      'utf8',
    );
    const result = auditDbSources([{ file: 'blob-schema.ts', src }], []);
    expect(result.tableCount).toBe(3);
    expect(result.errors).toEqual([]);
  });
});
