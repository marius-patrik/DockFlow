import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import settingsSchemaYaml from '../../../settings.yaml';

const settingsSchema: any = parseYaml(settingsSchemaYaml);

import {
  defaultVideoPreferences,
  deriveVideoPreferenceEffects,
  diffVideoPreferences,
  expandFilenamePattern,
  exportVideoPreferences,
  groupVideoPreferences,
  importVideoPreferences,
  normalizeVideoPreferences,
  parseLanguageOrder,
  rankByLanguageOrder,
  resetVideoPreferences,
  searchVideoPreferences,
  VIDEO_PREFERENCE_AREAS,
  VIDEO_PREFERENCES,
} from '../../../packages/client/src/lib/video-preferences';

describe('video preferences catalogue (§17)', () => {
  test('covers every VLC preference area with unique keys', () => {
    const groups = groupVideoPreferences();
    expect(groups.map((group) => group.area)).toEqual([...VIDEO_PREFERENCE_AREAS]);
    expect(new Set(VIDEO_PREFERENCES.map((entry) => entry.key)).size).toBe(
      VIDEO_PREFERENCES.length,
    );
    const videoPreferencesIds = VIDEO_PREFERENCES.map((entry) => entry.key);
    expect(new Set(videoPreferencesIds).size).toBe(videoPreferencesIds.length);
    expect([...videoPreferencesIds].sort()).toEqual([
      'video.audioLanguageOrder',
      'video.backgroundPlayback',
      'video.cacheFileMs',
      'video.cacheNetworkMs',
      'video.colourBlindSafe',
      'video.continuePlayback',
      'video.defaultDirectory',
      'video.deinterlaceDefault',
      'video.dockedSections',
      'video.doubleClick',
      'video.eqPresetDefault',
      'video.fullscreenDefault',
      'video.highContrast',
      'video.loopDefault',
      'video.maxHeightDefault',
      'video.metadataFetch',
      'video.miniPlayerOnHide',
      'video.mouseWheel',
      'video.networkMetadataFetch',
      'video.networkProxy',
      'video.normalisationDefault',
      'video.osdEnabled',
      'video.osdPosition',
      'video.parentalRatingCap',
      'video.playlistColumns',
      'video.playlistInSidebar',
      'video.recordingDirectory',
      'video.recordingPattern',
      'video.reducedMotion',
      'video.rememberPosition',
      'video.rememberRecent',
      'video.resampleQuality',
      'video.sapAnnounce',
      'video.shuffleDefault',
      'video.skipWatchedDefault',
      'video.snapshotDirectory',
      'video.snapshotFormat',
      'video.snapshotPattern',
      'video.snapshotResolution',
      'video.snapshotWithSubtitles',
      'video.statusReadout',
      'video.streamMuxer',
      'video.streamTtl',
      'video.subtitleAutoLoad',
      'video.subtitleEffect',
      'video.subtitleEncoding',
      'video.subtitleFontSize',
      'video.subtitleLanguageOrder',
      'video.subtitlePosition',
      'video.toolbarControls',
      'video.viewMode',
      'video.volumeStep',
      'video.wheelStepSec',
      'video.windowDecorations',
    ]);
    for (const entry of VIDEO_PREFERENCES) {
      expect(entry.key.startsWith('video.')).toBe(true);
      expect(entry.label.length).toBeGreaterThan(0);
      if (entry.type === 'select') {
        expect(entry.options?.some((option) => option.value === entry.default)).toBe(true);
      }
      if (entry.type === 'number') {
        expect(entry.default as number).toBeGreaterThanOrEqual(entry.min ?? 0);
        expect(entry.default as number).toBeLessThanOrEqual(entry.max ?? 0);
      }
    }
  });

  test('settings.yaml video section mirrors the catalogue (drift gate)', () => {
    const section = (
      settingsSchema as {
        sections: Array<{
          id: string;
          fields: Array<{ key: string; default: unknown; type: string }>;
        }>;
      }
    ).sections.find((entry) => entry.id === 'video');
    expect(section).toBeDefined();
    expect(section?.fields.map((field) => field.key)).toEqual(
      VIDEO_PREFERENCES.map((entry) => entry.key),
    );
    for (const [index, entry] of VIDEO_PREFERENCES.entries()) {
      expect(section?.fields[index]?.default).toEqual(entry.default);
    }
  });

  test('defaults are stock: empty diff, derived effects reproduce behaviour', () => {
    const defaults = defaultVideoPreferences();
    expect(diffVideoPreferences(defaults)).toEqual([]);
    const effects = deriveVideoPreferenceEffects(defaults);
    expect(effects.osdEnabled).toBe(true);
    expect(effects.volumeStepPercent).toBe(5);
    expect(effects.snapshotFormat).toBe('jpeg');
    expect(effects.mouseWheel).toBe('seek');
    expect(effects.wheelStepSec).toBe(5);
    expect(effects.maxHeight).toBeNull();
    expect(effects.normalisationTargetLufs).toBeNull();
    expect(effects.changedCount).toBe(0);
  });

  test('normalisation clamps, validates and drops unknown keys', () => {
    const values = normalizeVideoPreferences({
      'video.volumeStep': 999,
      'video.cacheNetworkMs': -50,
      'video.snapshotFormat': 'tiff',
      'video.osdEnabled': 'yes',
      'video.subtitleLanguageOrder': 'sk, en',
      'video.evil': true,
      volumeStep: 3,
    });
    expect(values['video.volumeStep']).toBe(25);
    expect(values['video.cacheNetworkMs']).toBe(0);
    expect(values['video.snapshotFormat']).toBe('jpeg');
    expect(values['video.osdEnabled']).toBe(true);
    expect(values['video.subtitleLanguageOrder']).toBe('sk, en');
    expect('video.evil' in values).toBe(false);
    expect(normalizeVideoPreferences(null)).toEqual(defaultVideoPreferences());
    expect(normalizeVideoPreferences('junk')).toEqual(defaultVideoPreferences());
    // Bare keys (import files) are accepted.
    expect(normalizeVideoPreferences({ volumeStep: 12 })['video.volumeStep']).toBe(12);
  });

  test('diff + per-area/all reset', () => {
    const values = normalizeVideoPreferences({
      'video.volumeStep': 10,
      'video.snapshotFormat': 'png',
      'video.loopDefault': 'all',
    });
    expect(diffVideoPreferences(values).map((entry) => entry.key)).toEqual([
      'video.volumeStep',
      'video.snapshotFormat',
      'video.loopDefault',
    ]);
    const audioReset = resetVideoPreferences(values, 'audio');
    expect(audioReset['video.volumeStep']).toBe(5);
    expect(audioReset['video.snapshotFormat']).toBe('png');
    expect(resetVideoPreferences(values, 'all')).toEqual(defaultVideoPreferences());
  });

  test('export/import round-trips non-defaults and reports unknown keys', () => {
    const values = normalizeVideoPreferences({
      'video.volumeStep': 10,
      'video.subtitleLanguageOrder': 'sk,en',
    });
    const exported = exportVideoPreferences(values, new Date('2026-12-27T00:00:00Z'));
    expect(exported.kind).toBe('dockflow-video-preferences');
    expect(Object.keys(exported.values).sort()).toEqual([
      'video.subtitleLanguageOrder',
      'video.volumeStep',
    ]);
    const imported = importVideoPreferences(exported);
    expect(imported.values).toEqual(values);
    expect(imported.rejected).toEqual([]);
    const messy = importVideoPreferences({ volumeStep: 7, nope: 1, 'video.loopDefault': 'one' });
    expect(messy.values['video.volumeStep']).toBe(7);
    expect(messy.values['video.loopDefault']).toBe('one');
    expect(messy.rejected).toEqual(['nope']);
    expect(importVideoPreferences(42).values).toEqual(defaultVideoPreferences());
  });

  test('advanced search finds knobs by label, key and area', () => {
    expect(searchVideoPreferences('').length).toBe(VIDEO_PREFERENCES.length);
    expect(searchVideoPreferences('snapshot').map((entry) => entry.key)).toContain(
      'video.snapshotFormat',
    );
    expect(searchVideoPreferences('video.cacheNetworkMs')).toHaveLength(1);
    expect(searchVideoPreferences('stream output').map((entry) => entry.key)).toEqual([
      'video.streamMuxer',
      'video.streamTtl',
      'video.sapAnnounce',
      'video.recordingDirectory',
      'video.recordingPattern',
    ]);
    expect(searchVideoPreferences('zzzz')).toEqual([]);
  });

  test('language order parsing + track ranking', () => {
    expect(parseLanguageOrder('SK, en ,sk, cs-CZ, !!')).toEqual(['sk', 'en', 'cs-cz']);
    expect(parseLanguageOrder('')).toEqual([]);
    const tracks = [{ language: 'en' }, { language: 'sk' }, { language: null }, { language: 'de' }];
    expect(rankByLanguageOrder(tracks, ['sk', 'en']).map((track) => track.language)).toEqual([
      'sk',
      'en',
      null,
      'de',
    ]);
  });

  test('filename patterns expand safely', () => {
    const now = new Date(2026, 11, 27);
    expect(
      expandFilenamePattern('{title}-{time}s', { title: 'Film: Part/2', positionSec: 61.6, now }),
    ).toBe('Film- Part-2-62s');
    expect(expandFilenamePattern('{title}-{date}-{seq}', { title: 'Rec', sequence: 7, now })).toBe(
      'Rec-20261227-007',
    );
    expect(expandFilenamePattern('', { title: '' })).toBe('video');
    expect(expandFilenamePattern('../../etc/passwd', { title: 'x' })).toBe('-..-etc-passwd');
  });

  test('derived effects resolve caps and normalisation targets', () => {
    const effects = deriveVideoPreferenceEffects(
      normalizeVideoPreferences({
        'video.maxHeightDefault': '720',
        'video.normalisationDefault': '-16',
        'video.audioLanguageOrder': 'cs,en',
      }),
    );
    expect(effects.maxHeight).toBe(720);
    expect(effects.normalisationTargetLufs).toBe(-16);
    expect(effects.audioLanguageOrder).toEqual(['cs', 'en']);
    expect(effects.changedCount).toBe(3);
  });

  test('derived effects expose loop/shuffle/double-click defaults (dead-settings wiring)', () => {
    const stock = deriveVideoPreferenceEffects(normalizeVideoPreferences({}));
    expect(stock.loopDefault).toBe('off');
    expect(stock.shuffleDefault).toBe(false);
    expect(stock.doubleClick).toBe('fullscreen');
    const custom = deriveVideoPreferenceEffects(
      normalizeVideoPreferences({
        'video.loopDefault': 'all',
        'video.shuffleDefault': true,
        'video.doubleClick': 'none',
      }),
    );
    expect(custom.loopDefault).toBe('all');
    expect(custom.shuffleDefault).toBe(true);
    expect(custom.doubleClick).toBe('none');
    expect(stock.skipWatchedDefault).toBe(false);
    expect(stock.rememberRecent).toBe(true);
    const dead = deriveVideoPreferenceEffects(
      normalizeVideoPreferences({
        'video.skipWatchedDefault': true,
        'video.rememberRecent': false,
      }),
    );
    expect(dead.skipWatchedDefault).toBe(true);
    expect(dead.rememberRecent).toBe(false);
    const junk = deriveVideoPreferenceEffects(
      normalizeVideoPreferences({ 'video.loopDefault': 'forever', 'video.doubleClick': 'zoom' }),
    );
    expect(junk.loopDefault).toBe('off');
    expect(junk.doubleClick).toBe('fullscreen');
  });

  test('derived effects expose group-C dead keys (osd/subtitle/stream/resume)', () => {
    const stock = deriveVideoPreferenceEffects(normalizeVideoPreferences({}));
    expect(stock.osdPosition).toBe('bottom');
    expect(stock.rememberPosition).toBe(true);
    expect(stock.subtitleAutoLoad).toBe(true);
    expect(stock.streamMuxer).toBe('hls');
    const custom = deriveVideoPreferenceEffects(
      normalizeVideoPreferences({
        'video.osdPosition': 'centre',
        'video.rememberPosition': false,
        'video.fullscreenDefault': true,
        'video.windowDecorations': false,
        'video.deinterlaceDefault': 'yadif',
        'video.resampleQuality': 'high',
        'video.subtitleAutoLoad': false,
        'video.subtitleEncoding': 'windows-1250',
        'video.subtitleFontSize': 150,
        'video.subtitlePosition': 10,
        'video.subtitleEffect': 'box',
        'video.defaultDirectory': 'media/films',
        'video.networkProxy': 'http://proxy:3128',
        'video.streamMuxer': 'mkv',
        'video.streamTtl': 5,
        'video.sapAnnounce': true,
      }),
    );
    expect(custom.osdPosition).toBe('centre');
    expect(custom.rememberPosition).toBe(false);
    expect(custom.fullscreenDefault).toBe(true);
    expect(custom.windowDecorations).toBe(false);
    expect(custom.deinterlaceDefault).toBe('yadif');
    expect(custom.resampleQuality).toBe('high');
    expect(custom.subtitleAutoLoad).toBe(false);
    expect(custom.subtitleEncoding).toBe('windows-1250');
    expect(custom.subtitleFontSizePercent).toBe(150);
    expect(custom.subtitlePositionPercent).toBe(10);
    expect(custom.subtitleEffect).toBe('box');
    expect(custom.defaultDirectory).toBe('media/films');
    expect(custom.networkProxy).toBe('http://proxy:3128');
    expect(custom.streamMuxer).toBe('mkv');
    expect(custom.streamTtl).toBe(5);
    expect(custom.sapAnnounce).toBe(true);
  });

  test('removed obsolete keys are dropped by normalisation', () => {
    const values = normalizeVideoPreferences({
      'video.hotkeyProfile': 'vlc',
      'video.clockSync': 'video',
      'video.hardwareAcceleration': 'nvenc',
      'video.streamChain': '#transcode{}',
    } as never);
    expect(
      Object.keys(values).filter((k) =>
        [
          'video.hotkeyProfile',
          'video.clockSync',
          'video.hardwareAcceleration',
          'video.streamChain',
        ].includes(k),
      ),
    ).toEqual([]);
  });
});
