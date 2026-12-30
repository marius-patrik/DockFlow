import { describe, expect, test } from 'bun:test';
import { formatVideoStatus } from '../../../packages/client/src/lib/format-video-status';
import { moveId } from '../../../packages/client/src/lib/move-id';
import { parseIdList } from '../../../packages/client/src/lib/parse-id-list';
import { parsePlaylistColumns } from '../../../packages/client/src/lib/parse-playlist-columns';
import { resolveAccessibility } from '../../../packages/client/src/lib/resolve-accessibility';
import { resolveVideoInterface } from '../../../packages/client/src/lib/resolve-video-interface';
import { resolveViewMode } from '../../../packages/client/src/lib/resolve-view-mode';
import { serialiseIdList } from '../../../packages/client/src/lib/serialise-id-list';
import { serialisePlaylistColumns } from '../../../packages/client/src/lib/serialise-playlist-columns';
import { SETTING_DEFAULTS } from '../../../packages/client/src/lib/settings-defaults';
import { statusIndicator } from '../../../packages/client/src/lib/status-indicator';
import { toggleId } from '../../../packages/client/src/lib/toggle-id';
import { videoContextItems } from '../../../packages/client/src/lib/video-context-items';
import {
  VIDEO_DOCKED_SECTIONS,
  VIDEO_TOOLBAR_CONTROLS,
} from '../../../packages/client/src/lib/video-interface';
import { VIDEO_PREFERENCES } from '../../../packages/client/src/lib/video-preferences';

describe('video interface (§26)', () => {
  test('toolbar spec order/hide/junk/new-control append', () => {
    const state = parseIdList('fullscreen,play,-cast,bogus,play', VIDEO_TOOLBAR_CONTROLS);
    expect(state.visible.slice(0, 2)).toEqual(['fullscreen', 'play']);
    expect(state.hidden).toEqual(['cast']);
    expect(state.visible).toContain('snapshot');
    expect(serialiseIdList(['play'], ['cast'])).toBe('play,-cast');
    expect(moveId(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(['a'], 'a', 1)).toEqual(['a']);
    const one = { visible: ['play'] as const, hidden: [] as const };
    expect(toggleId({ visible: [...one.visible], hidden: [] }, 'play').visible).toEqual(['play']);
  });

  test('columns widths clamp + round-trip', () => {
    const parsed = parsePlaylistColumns('title:9999,duration:10,-rating');
    expect(parsed.columns[0]).toEqual({ id: 'title', widthPx: 480 });
    expect(parsed.columns[1]).toEqual({ id: 'duration', widthPx: 48 });
    expect(parsed.hidden).toEqual(['rating']);
    const round = parsePlaylistColumns(serialisePlaylistColumns(parsed.columns, parsed.hidden));
    expect(round).toEqual(parsed);
  });

  test('view modes', () => {
    expect(resolveViewMode('minimal', false).showSidebar).toBe(false);
    expect(resolveViewMode('fullscreen-controller', false).controllerOnly).toBe(false);
    expect(resolveViewMode('fullscreen-controller', true).controllerOnly).toBe(true);
    expect(resolveViewMode('junk', true).mode).toBe('normal');
  });

  test('status line locale + buffering words', () => {
    expect(
      formatVideoStatus(
        { codec: 'hevc', bitrateKbps: 12500, bufferedSec: 4.26, droppedFrames: 12, rate: 1.5 },
        'en',
      ),
    ).toBe('HEVC · 12.5 Mb/s · 4.3s buffered · 12 dropped · 1.5×');
    expect(formatVideoStatus({ buffering: true })).toContain('Buffering');
    expect(formatVideoStatus({})).toBe('');
    expect(statusIndicator('error').label).toBe('Error');
  });

  test('accessibility resolution', () => {
    expect(resolveAccessibility({ reducedMotion: 'auto' }, true).reducedMotion).toBe(true);
    expect(resolveAccessibility({ reducedMotion: 'off' }, true).reducedMotion).toBe(false);
    const a11y = resolveAccessibility(
      { reducedMotion: 'on', highContrast: true, colourBlindSafe: true },
      false,
    );
    expect(a11y.classes).toHaveLength(3);
  });

  test('context menus are target-aware', () => {
    expect(videoContextItems('surface', { hasMedia: false })[0]?.id).toBe('video.openFile');
    expect(videoContextItems('surface', { hasMedia: true, playing: true })[0]?.label).toBe('Pause');
    expect(videoContextItems('playlist-item').map((i) => i.id)).toContain('video.queueRemove');
    expect(videoContextItems('library-item').map((i) => i.id)).toContain('video.libraryPlay');
  });

  test('settings keys exist in defaults + preference catalogue, resolve end-to-end', () => {
    for (const key of [
      'video.viewMode',
      'video.toolbarControls',
      'video.playlistColumns',
      'video.dockedSections',
      'video.statusReadout',
      'video.reducedMotion',
      'video.highContrast',
      'video.colourBlindSafe',
    ]) {
      expect(key in SETTING_DEFAULTS).toBe(true);
      expect(VIDEO_PREFERENCES.some((pref) => pref.key === key)).toBe(true);
    }
    const resolved = resolveVideoInterface(
      { 'video.viewMode': 'minimal', 'video.dockedSections': '-cast', 'video.statusReadout': true },
      {},
      { codec: 'h264', rate: 1 },
    );
    expect(resolved.view.showTransport).toBe(false);
    expect(resolved.sections.hidden).toEqual(['cast']);
    expect(resolved.sections.visible.length).toBe(VIDEO_DOCKED_SECTIONS.length - 1);
    expect(resolved.statusLine).toBe('H264');
  });
});
