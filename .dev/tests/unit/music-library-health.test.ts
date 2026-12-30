import { describe, expect, test } from 'bun:test';
import { buildLibraryBackup } from '../../../packages/client/src/lib/build-library-backup';
import { classifyTrackHealth } from '../../../packages/client/src/lib/classify-track-health';
import { duplicateGroups } from '../../../packages/client/src/lib/duplicate-groups';
import type { HealthTrack } from '../../../packages/client/src/lib/music-library-health';
import { normalizeIsrc } from '../../../packages/client/src/lib/normalize-isrc';
import { parseLibraryBackup } from '../../../packages/client/src/lib/parse-library-backup';
import { relinkSuggestions } from '../../../packages/client/src/lib/relink-suggestions';
import { restorePlan } from '../../../packages/client/src/lib/restore-plan';
import { sourceUsage } from '../../../packages/client/src/lib/source-usage';

function track(partial: Partial<HealthTrack> & { id: number }): HealthTrack {
  return {
    title: 'Song',
    artist: 'Artist',
    album: 'Album',
    durationMs: 200_000,
    isrc: null,
    residency: 'server',
    location: '/data/music/objects/abc.flac',
    format: 'flac',
    sizeBytes: 20_000_000,
    source: 'upload',
    favourite: false,
    rating: 0,
    artworkUrl: null,
    ...partial,
  };
}

describe('music library health', () => {
  test('ISRC normalisation ignores punctuation and case', () => {
    expect(normalizeIsrc('cz-a01-23-00001')).toBe('CZA012300001');
    expect(normalizeIsrc(null)).toBe('');
  });

  test('duplicates group by ISRC and keep the lossless server copy', () => {
    const groups = duplicateGroups([
      track({ id: 1, isrc: 'CZ-A01-23-00001', format: 'mp3', sizeBytes: 5_000_000 }),
      track({ id: 2, isrc: 'CZA012300001', format: 'flac' }),
      track({ id: 3, title: 'Other', isrc: 'CZA012300002' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.reason).toBe('isrc');
    expect(groups[0]?.keepBestId).toBe(2);
    expect(groups[0]?.reclaimableBytes).toBe(5_000_000);
  });

  test('metadata duplicates fold diacritics and respect duration clusters', () => {
    const groups = duplicateGroups([
      track({ id: 1, artist: 'Yzomandias', title: 'Co Ty Oči??', durationMs: 180_000 }),
      track({ id: 2, artist: 'yzomandias', title: 'co ty oci', durationMs: 181_500 }),
      // Same name, very different duration: a different recording.
      track({ id: 3, artist: 'Yzomandias', title: 'Co Ty Oči??', durationMs: 300_000 }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.trackIds.sort()).toEqual([1, 2]);
  });

  test('unknown durations cluster only within the same album', () => {
    const groups = duplicateGroups([
      track({ id: 1, durationMs: null, album: 'A' }),
      track({ id: 2, durationMs: null, album: 'B' }),
      track({ id: 3, durationMs: null, album: 'A' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.trackIds.sort()).toEqual([1, 3]);
  });

  test('health classification: missing, corrupt, remote, client', () => {
    expect(classifyTrackHealth(track({ id: 1 }), { exists: false, sizeBytes: null }).state).toBe(
      'missing',
    );
    expect(classifyTrackHealth(track({ id: 1 }), { exists: true, sizeBytes: 0 }).state).toBe(
      'corrupt',
    );
    expect(
      classifyTrackHealth(track({ id: 1 }), { exists: true, sizeBytes: 10, probeOk: false }).state,
    ).toBe('corrupt');
    expect(
      classifyTrackHealth(track({ id: 1, residency: 'remote', location: null }), {
        exists: false,
        sizeBytes: null,
      }).state,
    ).toBe('remote');
    expect(
      classifyTrackHealth(track({ id: 1, residency: 'client' }), {
        exists: false,
        sizeBytes: null,
      }).state,
    ).toBe('client-unverified');
    expect(classifyTrackHealth(track({ id: 1 }), { exists: true, sizeBytes: 10 }).state).toBe('ok');
  });

  test('relink suggestions rank filename + size + duration agreement', () => {
    const suggestions = relinkSuggestions(track({ id: 1, title: 'Blue Sky', artist: 'Eva' }), [
      { objectName: 'deadbeef.flac', sizeBytes: 1 },
      { objectName: 'Eva - Blue Sky.flac', sizeBytes: 20_000_000, durationMs: 200_500 },
    ]);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.objectName).toContain('Blue Sky');
    expect(suggestions[0]?.score).toBeGreaterThan(100);
  });

  test('source usage totals and quota', () => {
    const usage = sourceUsage(
      [
        track({ id: 1, sizeBytes: 600 }),
        track({ id: 2, sizeBytes: 600, source: 'youtube' }),
        track({ id: 3, residency: 'remote', sizeBytes: null, source: 'catalogue' }),
      ],
      1000,
    );
    expect(usage.totalTracks).toBe(3);
    expect(usage.serverBytes).toBe(1200);
    expect(usage.overQuota).toBe(true);
    expect(usage.bySource).toHaveLength(3);
  });

  test('backup round-trip strips paths and restore plan skips existing', () => {
    const tracks = [
      track({ id: 1, isrc: 'CZA012300001', artworkUrl: '/api/music/artwork/1' }),
      track({ id: 2, title: 'Second', location: '/data/music/objects/def.mp3', format: 'mp3' }),
    ];
    const backup = buildLibraryBackup(
      tracks,
      [{ name: 'Favourites', kind: 'manual', trackIds: [1, 2, 99], rules: null }],
      '2026-12-27T00:00:00Z',
    );
    expect(backup.tracks[0]?.objectName).toBe('abc.flac');
    expect(backup.tracks[0]?.artworkUrl).toBeNull();
    expect(backup.playlists[0]?.trackKeys).toHaveLength(2);

    const parsed = parseLibraryBackup(JSON.parse(JSON.stringify(backup)));
    const plan = restorePlan(parsed, [track({ id: 7, isrc: 'cz-a01-23-00001' })]);
    expect(plan.skipped).toBe(1);
    expect(plan.create).toHaveLength(1);
    expect(plan.create[0]?.title).toBe('Second');
    expect(Object.values(plan.existingByKey)).toEqual([7]);
  });

  test('backup parser refuses junk and path traversal in object names', () => {
    expect(() => parseLibraryBackup({ format: 'nope' })).toThrow();
    expect(() => parseLibraryBackup(null)).toThrow();
    const parsed = parseLibraryBackup({
      format: 'dockflow-music-backup',
      version: 1,
      tracks: [{ title: 'X', objectName: '../../etc/passwd' }],
      playlists: [],
    });
    expect(parsed.tracks[0]?.objectName).toBe('passwd');
  });
});
