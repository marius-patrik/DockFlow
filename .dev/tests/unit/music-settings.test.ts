import { describe, expect, test } from 'bun:test';
import { crossfadeInFactor } from '../../../packages/client/src/lib/crossfade-in-factor';
import { crossfadeOutFactor } from '../../../packages/client/src/lib/crossfade-out-factor';
import { deleteCustomEqPreset } from '../../../packages/client/src/lib/delete-custom-eq-preset';
import { effectiveStreamQuality } from '../../../packages/client/src/lib/effective-stream-quality';
import { filterExplicit } from '../../../packages/client/src/lib/filter-explicit';
import { isMeteredConnection } from '../../../packages/client/src/lib/is-metered-connection';
import { lyricsSourcePlan } from '../../../packages/client/src/lib/lyrics-source-plan';
import { moveSection } from '../../../packages/client/src/lib/music-settings-move-section';
import { musicStreamUrl } from '../../../packages/client/src/lib/music-stream-url';
import { nextScanAt } from '../../../packages/client/src/lib/next-scan-at';
import { normaliseSections } from '../../../packages/client/src/lib/normalise-sections';
import { normaliseSourcePriority } from '../../../packages/client/src/lib/normalise-source-priority';
import { orderHomeSections } from '../../../packages/client/src/lib/order-home-sections';
import { parseCustomEqPresets } from '../../../packages/client/src/lib/parse-custom-eq-presets';
import { pickAutoTagCandidate } from '../../../packages/client/src/lib/pick-auto-tag-candidate';
import { resolveMusicSettings } from '../../../packages/client/src/lib/resolve-music-settings';
import { saveCustomEqPreset } from '../../../packages/client/src/lib/save-custom-eq-preset';
import { storageWithinLimit } from '../../../packages/client/src/lib/storage-within-limit';
import { toggleSection } from '../../../packages/client/src/lib/toggle-section';
import { visualizerModeForDefault } from '../../../packages/client/src/lib/visualizer-mode-for-default';

describe('resolveMusicSettings', () => {
  test('defaults reproduce stock behaviour', () => {
    const s = resolveMusicSettings({});
    expect(s.streamQuality).toBe('original');
    expect(s.meteredStreamQuality).toBe('normal');
    expect(s.normalise).toBe(true);
    expect(s.gapless).toBe(true);
    expect(s.explicitFilter).toBe(false);
    expect(s.sidebarSections.at(-1)).toEqual({ id: 'settings', visible: true });
    expect(s.lyricsSources).toEqual(['lrclib', 'embedded', 'genius']);
  });

  test('junk values clamp and fall back', () => {
    const s = resolveMusicSettings({
      'music.streamQuality': 'ultra',
      'music.crossfadeSec': 99,
      'music.storageLimitMb': -5,
      'music.density': 'roomy',
      'music.visualizerDefault': 'lasers',
      'music.notifications': 'yes',
    });
    expect(s.streamQuality).toBe('original');
    expect(s.crossfadeSec).toBe(12);
    expect(s.storageLimitMb).toBe(0);
    expect(s.density).toBe('comfortable');
    expect(s.visualizerDefault).toBe('bars');
    expect(s.notifications).toBe(false);
  });
});

describe('quality per network', () => {
  test('metered detection and effective quality', () => {
    const s = resolveMusicSettings({
      'music.streamQuality': 'high',
      'music.meteredStreamQuality': 'low',
    });
    expect(isMeteredConnection(null)).toBe(false);
    expect(isMeteredConnection({ saveData: true })).toBe(true);
    expect(isMeteredConnection({ type: 'cellular' })).toBe(true);
    expect(isMeteredConnection({ effectiveType: '2g' })).toBe(true);
    expect(isMeteredConnection({ effectiveType: '4g', type: 'wifi' })).toBe(false);
    expect(effectiveStreamQuality(s, { type: 'wifi' })).toBe('high');
    expect(effectiveStreamQuality(s, { saveData: true })).toBe('low');
    expect(musicStreamUrl(7, 'original')).toBe('/api/music/stream/7');
    expect(musicStreamUrl(7, 'low')).toBe('/api/music/stream/7?quality=low');
  });
});

describe('sections', () => {
  test('order, visibility, unknown dropped, new appended, settings locked', () => {
    const sections = normaliseSections(
      JSON.stringify([
        { id: 'stats', visible: false },
        { id: 'nope', visible: true },
        { id: 'settings', visible: false },
        { id: 'stats', visible: true },
      ]),
      ['browse', 'stats', 'settings'],
    );
    expect(sections).toEqual([
      { id: 'stats', visible: false },
      { id: 'settings', visible: true },
      { id: 'browse', visible: true },
    ]);
    expect(moveSection(sections, 'browse', -1).map((s) => s.id)).toEqual([
      'stats',
      'browse',
      'settings',
    ]);
    expect(moveSection(sections, 'stats', -1)).toEqual(sections);
    expect(toggleSection(sections, 'settings')[1]!.visible).toBe(true);
    expect(toggleSection(sections, 'stats')[0]!.visible).toBe(true);
  });

  test('source priority dedupes and completes', () => {
    expect(
      normaliseSourcePriority('genius, lrclib, genius, bogus', ['lrclib', 'embedded', 'genius']),
    ).toEqual(['genius', 'lrclib', 'embedded']);
  });
});

describe('explicit filter, storage, scan', () => {
  test('explicit markers filtered only when enabled', () => {
    const tracks = [
      { title: 'Song (Explicit)', album: 'A' },
      { title: 'Song', album: 'A (Clean)' },
      { title: 'Other', album: 'B' },
    ];
    expect(filterExplicit(tracks, false)).toHaveLength(3);
    expect(filterExplicit(tracks, true).map((t) => t.title)).toEqual(['Song', 'Other']);
  });

  test('storage limit and scan schedule', () => {
    expect(storageWithinLimit(10 ** 12, 0)).toBe(true);
    expect(storageWithinLimit(2 * 1024 * 1024, 1)).toBe(false);
    expect(nextScanAt(1000, 0)).toBeNull();
    expect(nextScanAt(1000, 2)).toBe(1000 + 2 * 3_600_000);
  });
});

describe('custom EQ presets', () => {
  test('save, replace, clamp, built-in names refused, delete', () => {
    let presets = saveCustomEqPreset([], 'Mine', [99, 1, 2]);
    expect(presets).toHaveLength(1);
    expect(presets[0]!.gains[0]).toBe(12);
    expect(presets[0]!.gains).toHaveLength(10);
    presets = saveCustomEqPreset(presets, 'mine', [0, 0, 0]);
    expect(presets).toHaveLength(1);
    expect(saveCustomEqPreset(presets, 'rock', [1])).toHaveLength(1);
    expect(parseCustomEqPresets(JSON.stringify(presets))).toEqual(presets);
    expect(parseCustomEqPresets('not json')).toEqual([]);
    expect(deleteCustomEqPreset(presets, 'MINE')).toEqual([]);
  });
});

describe('dead-settings wiring (group C)', () => {
  test('crossfade factors are equal-power and bounded', () => {
    expect(crossfadeOutFactor(10, 0)).toBe(1);
    expect(crossfadeOutFactor(5, 5)).toBe(1);
    expect(crossfadeOutFactor(0, 5)).toBe(0);
    expect(crossfadeOutFactor(2.5, 5)).toBeCloseTo(Math.SQRT1_2);
    expect(crossfadeInFactor(0, 5)).toBe(0);
    expect(crossfadeInFactor(5, 5)).toBe(1);
    expect(crossfadeInFactor(2.5, 5)).toBeCloseTo(Math.SQRT1_2);
  });

  test('auto-tag picks only a confident candidate', () => {
    expect(pickAutoTagCandidate([])).toBeNull();
    expect(pickAutoTagCandidate([{ score: 40 }, { score: 79 }])).toBeNull();
    expect(pickAutoTagCandidate([{ score: 40 }, { score: 95 }])?.score).toBe(95);
  });

  test('lyrics source priority honours embedded vs lrclib order', () => {
    expect(lyricsSourcePlan(['embedded', 'lrclib'], true)).toBe('embedded');
    expect(lyricsSourcePlan(['lrclib', 'embedded'], true)).toBe('lrclib');
    expect(lyricsSourcePlan(['embedded', 'lrclib'], false)).toBe('lrclib');
    expect(lyricsSourcePlan(['genius'], false)).toBeNull();
  });

  test('visualizer default maps to Now Playing modes', () => {
    expect(visualizerModeForDefault('bars')).toBe('spectrum');
    expect(visualizerModeForDefault('wave')).toBe('waveform');
    expect(visualizerModeForDefault('circles')).toBe('aurora');
    expect(visualizerModeForDefault('off')).toBeNull();
  });

  test('home sections order and visibility map to Discover sections', () => {
    const ordered = orderHomeSections([
      { id: 'newReleases', visible: true },
      { id: 'recentlyPlayed', visible: false },
      { id: 'madeForYou', visible: true },
      { id: 'favourites', visible: true },
    ]);
    expect(ordered).toEqual(['newInLibrary', 'madeForYou', 'quickPicks', 'becauseYouListened']);
  });
});
