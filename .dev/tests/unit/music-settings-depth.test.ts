import { describe, expect, test } from 'bun:test';
import { addLibraryRoot } from '@/lib/add-library-root';
import { autoplayPlan } from '@/lib/autoplay-plan';
import { moveTrackColumn } from '@/lib/move-track-column';
import { parseLibraryRoots } from '@/lib/parse-library-roots';
import { parseTrackColumns } from '@/lib/parse-track-columns';
import { rankSimilarTracks } from '@/lib/rank-similar-tracks';
import { removeLibraryRoot } from '@/lib/remove-library-root';
import { scanDue } from '@/lib/scan-due';
import { similarTrackScore } from '@/lib/similar-track-score';
import { toggleLibraryRoot } from '@/lib/toggle-library-root';
import { toggleTrackColumn } from '@/lib/toggle-track-column';
import { trackColumnLine } from '@/lib/track-column-line';
import { validateLibraryRootPath } from '@/lib/validate-library-root-path';

describe('library roots', () => {
  test('validates workspace-relative paths only', () => {
    expect(validateLibraryRootPath('music/rock')).toEqual({ ok: true, path: 'music/rock' });
    expect(validateLibraryRootPath('./music\\pop/')).toEqual({ ok: true, path: 'music/pop' });
    for (const bad of ['/etc', 'C:\\music', '//nas/share', '../outside', 'a/../../b', '', '.']) {
      expect(validateLibraryRootPath(bad).ok).toBe(false);
    }
    expect(validateLibraryRootPath('.env').ok).toBe(false);
    expect(validateLibraryRootPath('data/music').ok).toBe(false);
    expect(validateLibraryRootPath('packages/client/src/data/music').ok).toBe(true);
  });

  test('parse repairs junk, dedupes, caps', () => {
    const roots = parseLibraryRoots(
      JSON.stringify([
        { path: 'music', enabled: false },
        { path: 'music' },
        { path: '/abs' },
        'podcasts',
        42,
        null,
      ]),
    );
    expect(roots).toEqual([
      { path: 'music', enabled: false },
      { path: 'podcasts', enabled: true },
    ]);
    expect(parseLibraryRoots('not json')).toEqual([]);
    expect(parseLibraryRoots(undefined)).toEqual([]);
  });

  test('add/remove/toggle', () => {
    const added = addLibraryRoot([], 'music');
    expect(added.roots).toEqual([{ path: 'music', enabled: true }]);
    expect(addLibraryRoot(added.roots, 'music').error).toContain('already');
    expect(addLibraryRoot([], '../x').error).toBeTruthy();
    expect(toggleLibraryRoot(added.roots, 'music')[0]!.enabled).toBe(false);
    expect(removeLibraryRoot(added.roots, 'music')).toEqual([]);
  });

  test('scan due decision', () => {
    const base = { intervalHours: 24, nowMs: 100 * 3_600_000, enabledRoots: 1 };
    expect(scanDue({ ...base, lastScanMs: null })).toBe(true);
    expect(scanDue({ ...base, lastScanMs: 90 * 3_600_000 })).toBe(false);
    expect(scanDue({ ...base, lastScanMs: 70 * 3_600_000 })).toBe(true);
    expect(scanDue({ ...base, lastScanMs: null, intervalHours: 0 })).toBe(false);
    expect(scanDue({ ...base, lastScanMs: null, enabledRoots: 0 })).toBe(false);
  });
});

describe('track columns', () => {
  test('defaults reproduce the stock secondary line', () => {
    const columns = parseTrackColumns('');
    const line = trackColumnLine(
      {
        artist: 'Yzomandias',
        album: 'Album',
        durationMs: 185000,
        residency: 'server',
        format: 'flac',
        genre: 'rap',
        year: 2024,
        bpm: 140,
        musicalKey: '8A',
        rating: 0,
      },
      columns,
      () => '3:05',
    );
    expect(line).toBe('Yzomandias · Album · 3:05 · server · flac · rap · 2024 · 140 BPM · 8A');
  });

  test('order/visibility/junk repair', () => {
    const columns = parseTrackColumns(
      JSON.stringify([
        { id: 'genre', visible: true },
        { id: 'bogus' },
        { id: 'artist', visible: false },
      ]),
    );
    expect(columns[0]).toEqual({ id: 'genre', visible: true });
    expect(columns).toHaveLength(10);
    const line = trackColumnLine(
      { artist: 'A', genre: 'rock', durationMs: 1000 },
      columns,
      () => '0:01',
    );
    expect(line.startsWith('rock · 0:01')).toBe(true);
    expect(line.split(' · ')[0]).toBe('rock');
    const moved = moveTrackColumn(columns, 'genre', 1);
    expect(moved[1]!.id).toBe('genre');
    expect(toggleTrackColumn(columns, 'genre')[0]!.visible).toBe(false);
  });
});

describe('autoplay similar', () => {
  const seed = {
    id: 1,
    title: 'Seed',
    artist: 'Yzomandias',
    genre: 'rap',
    year: 2023,
    bpm: 140,
    energy: 0.8,
  };
  const candidates = [
    seed,
    { id: 2, title: 'Same artist', artist: 'yzomandias', genre: 'rap', year: 2024, bpm: 142 },
    { id: 3, title: 'Same genre', artist: 'Other', genre: 'Rap', year: 1995, bpm: 90 },
    { id: 4, title: 'Unrelated', artist: 'Far', genre: 'jazz', year: 1960, bpm: 60 },
    { id: 5, title: 'Excluded', artist: 'Yzomandias', genre: 'rap' },
  ];

  test('scores with reasons, diacritics/case folded', () => {
    const scored = similarTrackScore(seed, candidates[1]!);
    expect(scored.reasons).toContain('same artist');
    expect(scored.reasons).toContain('same genre');
    expect(scored.score).toBeGreaterThan(70);
  });

  test('ranks, excludes seeds and excluded ids', () => {
    const ranked = rankSimilarTracks([seed], candidates, { excludeIds: [5], limit: 10 });
    expect(ranked.map((entry) => entry.track.id)).toEqual([2, 3, 4]);
    expect(rankSimilarTracks([], candidates, { limit: 2 })).toHaveLength(2);
  });

  test('autoplay plan gates', () => {
    const base = { enabled: true, repeat: 'off' as const, auto: true, queueLength: 3 };
    expect(autoplayPlan(base)).toBe(true);
    expect(autoplayPlan({ ...base, enabled: false })).toBe(false);
    expect(autoplayPlan({ ...base, repeat: 'all' })).toBe(false);
    expect(autoplayPlan({ ...base, repeat: 'one' })).toBe(false);
    expect(autoplayPlan({ ...base, auto: false })).toBe(false);
    expect(autoplayPlan({ ...base, queueLength: 0 })).toBe(false);
  });
});
