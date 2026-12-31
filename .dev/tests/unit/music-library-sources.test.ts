import { describe, expect, test } from 'bun:test';
import { classifyIngestFiles } from '../../../packages/client/src/lib/classify-ingest-files';
import { coalesceWatchEvents } from '../../../packages/client/src/lib/coalesce-watch-events';
import { dedupeLibrarySources } from '../../../packages/client/src/lib/dedupe-library-sources';
import { libraryShareAccess } from '../../../packages/client/src/lib/library-share-access';
import { librarySourceCatalogue } from '../../../packages/client/src/lib/library-source-catalogue';
import { scanProgress } from '../../../packages/client/src/lib/music-library-sources-scan-progress';
import { normalizeLibrarySource } from '../../../packages/client/src/lib/normalize-library-source';
import { planChunkedUpload } from '../../../packages/client/src/lib/plan-chunked-upload';
import { planIncrementalScan } from '../../../packages/client/src/lib/plan-incremental-scan';
import { validateRemoteSource } from '../../../packages/client/src/lib/validate-remote-source';
import { visibleLibrarySources } from '../../../packages/client/src/lib/visible-library-sources';

describe('music library sources', () => {
  test('catalogue covers every kind with honest status', () => {
    const catalogue = librarySourceCatalogue();
    expect(catalogue.length).toBe(10);
    expect(catalogue.find((s) => s.kind === 'subsonic')?.status).toBe('config-validated');
    expect(catalogue.find((s) => s.kind === 'local-folder')?.recursive).toBe(true);
  });

  test('normalize drops junk and never keeps credentials', () => {
    expect(normalizeLibrarySource(null)).toBeNull();
    expect(normalizeLibrarySource({ kind: 'nope' })).toBeNull();
    expect(normalizeLibrarySource({ kind: 'local-folder', location: '../etc' })).toBeNull();
    const source = normalizeLibrarySource({
      kind: 'subsonic',
      location: 'https://music.example.com',
      password: 'secret',
      sharedWith: [
        { accountId: 'b', role: 'player' },
        { accountId: '', role: 'editor' },
      ],
    });
    expect(source?.hasCredential).toBe(true);
    expect(source).toMatchObject({ hasCredential: true });
    expect(
      Object.keys(source ?? {}).filter(
        (k) => k.toLowerCase().includes('password') || k.toLowerCase().includes('secret'),
      ),
    ).toEqual([]);
    expect(source?.sharedWith).toEqual([{ accountId: 'b', role: 'player' }]);
    const deduped = dedupeLibrarySources([
      source!,
      { ...source!, id: 'x', location: 'https://music.example.com/' },
    ]);
    expect(deduped.length).toBe(1);
  });

  test('classify ingest buckets', () => {
    const { counts, files } = classifyIngestFiles([
      'song.flac',
      'list.m3u8',
      'cover.jpg',
      'song.lrc',
      '.hidden.mp3',
      'evil.mp3.exe',
      'notes.md',
      'album.cue',
    ]);
    expect(counts).toEqual({ audio: 1, playlist: 2, artwork: 1, lyrics: 1, ignored: 3 });
    expect(files.find((f) => f.name === 'evil.mp3.exe')?.bucket).toBe('ignored');
  });

  test('incremental scan diff', () => {
    const previous = [
      { path: 'a.mp3', sizeBytes: 10, modifiedMs: 1 },
      { path: 'b.mp3', sizeBytes: 10, modifiedMs: 1 },
      { path: 'gone.mp3', sizeBytes: 10, modifiedMs: 1 },
    ];
    const current = [
      { path: 'a.mp3', sizeBytes: 10, modifiedMs: 1 },
      { path: 'b.mp3', sizeBytes: 12, modifiedMs: 2 },
      { path: 'new.mp3', sizeBytes: 5, modifiedMs: 3 },
    ];
    const plan = planIncrementalScan(previous, current);
    expect(plan.added).toEqual(['new.mp3']);
    expect(plan.changed).toEqual(['b.mp3']);
    expect(plan.removed).toEqual(['gone.mp3']);
    expect(plan.unchanged).toBe(1);
    expect(plan.work).toEqual(['b.mp3', 'new.mp3']);
    expect(planIncrementalScan(previous, current, 'full').workTotal).toBe(3);
  });

  test('watch coalescing cancels add+remove and debounces', () => {
    const result = coalesceWatchEvents(
      [
        { path: 'a.mp3', type: 'add', atMs: 1000 },
        { path: 'a.mp3', type: 'remove', atMs: 1100 },
        { path: 'b.mp3', type: 'change', atMs: 1200 },
        { path: 'b.mp3', type: 'change', atMs: 1300 },
        { path: 'c.mp3', type: 'rename', toPath: 'd.mp3', atMs: 1400 },
      ],
      1500,
      2000,
    );
    expect(result.actions.map((a) => a.path)).toEqual(['b.mp3', 'c.mp3']);
    expect(result.flushAtMs).toBe(2900);
    expect(result.ready).toBe(false);
    expect(coalesceWatchEvents(result.actions, 1500, 3000).ready).toBe(true);
  });

  test('scan progress eta', () => {
    const progress = scanProgress({
      done: 50,
      total: 200,
      startedAtMs: 0,
      nowMs: 10_000,
      errors: 2,
    });
    expect(progress.percent).toBe(25);
    expect(progress.ratePerSec).toBe(5);
    expect(progress.etaSec).toBe(30);
    expect(progress.errors).toBe(2);
    expect(scanProgress({ done: 0, total: 0, startedAtMs: 0 }).complete).toBe(true);
  });

  test('chunked upload resume plan', () => {
    const plan = planChunkedUpload({
      sizeBytes: 10 * 1024 * 1024,
      chunkBytes: 4 * 1024 * 1024,
      received: [{ start: 0, end: 4 * 1024 * 1024 }],
    });
    expect(plan.chunkCount).toBe(3);
    expect(plan.missing.map((c) => c.index)).toEqual([1, 2]);
    expect(plan.resumeOffset).toBe(4 * 1024 * 1024);
    expect(plan.complete).toBe(false);
    const done = planChunkedUpload({
      sizeBytes: 100,
      received: [{ start: 0, end: 100 }],
    });
    expect(done.complete).toBe(true);
  });

  test('remote source validation redacts and builds endpoints', () => {
    const ok = validateRemoteSource('subsonic', {
      url: 'https://music.example.com',
      username: 'user',
      password: 'secret',
    });
    expect(ok.ok).toBe(true);
    expect(ok.endpoints[0]).toContain('/rest/ping.view');
    expect(JSON.stringify(ok).split('secret')).toHaveLength(1);
    expect(validateRemoteSource('jellyfin', { url: 'ftp://x' }).ok).toBe(false);
    expect(validateRemoteSource('s3', { bucket: 'my-music', region: 'eu-central-1' }).ok).toBe(
      true,
    );
    expect(validateRemoteSource('s3', { bucket: 'Bad Bucket', region: 'nowhere' }).ok).toBe(false);
    expect(validateRemoteSource('smb-nfs', { path: '/mnt/music' }).ok).toBe(true);
  });

  test('share access and isolation', () => {
    expect(libraryShareAccess({ ownerId: 'a', viewerId: 'a' }).canShare).toBe(true);
    expect(libraryShareAccess({ ownerId: 'a', viewerId: 'b' }).canRead).toBe(false);
    const player = libraryShareAccess({ ownerId: 'a', viewerId: 'b', role: 'player' });
    expect(player.canPlay).toBe(true);
    expect(player.canEdit).toBe(false);
    const source = normalizeLibrarySource({
      kind: 'local-folder',
      location: 'music',
      ownerId: 'a',
      sharedWith: [{ accountId: 'b', role: 'viewer' }],
    })!;
    expect(visibleLibrarySources([source], 'b').length).toBe(1);
    expect(visibleLibrarySources([source], 'c').length).toBe(0);
  });
});
