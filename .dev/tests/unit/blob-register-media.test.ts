import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getTableColumns } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { musicTracks, videoLibraryItems } from '../../../packages/client/src/db/schema';
import { mediaContentType } from '../../../packages/server/src/blob-register-media';
import { blobStorageKey } from '../../../packages/server/src/blob-storage-key';
import { LocalBlobStore } from '../../../packages/server/src/blob-store';
import { sha256Hex } from '../../../packages/server/src/sha256-hex';

/**
 * Register music/video bytes (#323): existing media files enter the
 * content-addressed store by hardlink, media rows carry a blob_sha FK,
 * and the source path stays the read path (expand step).
 */

describe('media blob registration (#323)', () => {
  let root: string;
  let mediaDir: string;
  let store: LocalBlobStore;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'dockflow-blob-register-'));
    mediaDir = await mkdtemp(path.join(tmpdir(), 'dockflow-media-'));
    store = new LocalBlobStore(root);
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
    await rm(mediaDir, { recursive: true, force: true });
  });

  test('putFile registers existing bytes and leaves the source in place', async () => {
    const bytes = new TextEncoder().encode('fake flac bytes');
    const source = path.join(mediaDir, 'track.flac');
    await writeFile(source, bytes);

    const put = await store.putFile(source);
    expect(put.sha256).toBe(sha256Hex(bytes));
    expect(put.sizeBytes).toBe(bytes.byteLength);
    expect(put.storageKey).toBe(blobStorageKey(put.sha256));
    expect(put.deduped).toBe(false);
    expect(new TextDecoder().decode(await store.get(put.sha256))).toBe('fake flac bytes');
    // Source untouched: location/path remain the read paths.
    expect(await readFile(source, 'utf8')).toBe('fake flac bytes');
  });

  test('putFile dedups identical media and shares the inode where possible', async () => {
    const bytes = new TextEncoder().encode('same movie');
    const first = path.join(mediaDir, 'a.mkv');
    const second = path.join(mediaDir, 'b.mkv');
    await writeFile(first, bytes);
    await writeFile(second, bytes);

    const putFirst = await store.putFile(first);
    const putSecond = await store.putFile(second);
    expect(putSecond.sha256).toBe(putFirst.sha256);
    expect(putSecond.deduped).toBe(true);

    const stored = path.join(root, ...putFirst.storageKey.split('/'));
    const [sourceInfo, storedInfo] = await Promise.all([stat(first), stat(stored)]);
    // Hardlink on one filesystem: registration adds no second copy.
    expect(storedInfo.ino).toBe(sourceInfo.ino);
    expect(storedInfo.nlink).toBeGreaterThanOrEqual(2);
  });

  test('putFile on a missing file surfaces ENOENT for the skip path', async () => {
    let caught: NodeJS.ErrnoException | undefined;
    try {
      await store.putFile(path.join(mediaDir, 'gone.mp3'));
    } catch (error) {
      caught = error as NodeJS.ErrnoException;
    }
    expect(caught?.code).toBe('ENOENT');
  });

  test('content types resolve by media extension', () => {
    expect(mediaContentType('/music/objects/abc.flac')).toBe('audio/flac');
    expect(mediaContentType('/video/Film.MKV')).toBe('video/x-matroska');
    expect(mediaContentType('/video/film.mp4')).toBe('video/mp4');
    expect(mediaContentType('/music/track.xyz')).toBeNull();
  });

  test('music/video rows carry an indexed blob_sha FK to the catalogue', () => {
    for (const [table, indexName] of [
      [musicTracks, 'music_tracks_blob_idx'],
      [videoLibraryItems, 'video_library_items_blob_idx'],
    ] as const) {
      const column = getTableColumns(table).blobSha;
      expect(column.name).toBe('blob_sha');
      expect(column.notNull).toBe(false);
      const config = getTableConfig(table);
      expect(config.indexes.map((index) => index.config.name)).toContain(indexName);
      const fk = config.foreignKeys.find((candidate) =>
        candidate.reference().columns.some((col) => col.name === 'blob_sha'),
      );
      expect(fk).toBeDefined();
      expect(fk?.reference().foreignColumns.map((col) => col.name)).toEqual(['sha256']);
    }
  });
});
