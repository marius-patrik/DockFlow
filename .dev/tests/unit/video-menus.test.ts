import { describe, expect, test } from 'bun:test';
import { evaluateMenus } from '../../../packages/client/src/lib/evaluate-menus';
import { normaliseMenuState } from '../../../packages/client/src/lib/normalise-menu-state';
import { searchMenuItems } from '../../../packages/client/src/lib/search-menu-items';
import { VIDEO_MENU_ITEMS, VIDEO_MENUS } from '../../../packages/client/src/lib/video-menus';

describe('video menus (§33)', () => {
  test('eight VLC menus, every item has section + command, ids unique', () => {
    expect(VIDEO_MENUS.map((menu) => menu.id)).toEqual([
      'media',
      'playback',
      'audio',
      'video',
      'subtitle',
      'tools',
      'view',
      'help',
    ]);
    for (const menu of VIDEO_MENUS) {
      expect(VIDEO_MENU_ITEMS.some((item) => item.menu === menu.id)).toBe(true);
    }
    expect(new Set(VIDEO_MENU_ITEMS.map((item) => item.id)).size).toBe(VIDEO_MENU_ITEMS.length);
    for (const item of VIDEO_MENU_ITEMS) {
      expect(item.section.length).toBeGreaterThan(0);
      expect(item.commandId.startsWith('video.')).toBe(true);
      if (item.mcp) expect(item.mcp.startsWith('video.')).toBe(true);
    }
  });

  test('no media: open items enabled, media items disabled with reason', () => {
    const items = evaluateMenus({});
    const byId = new Map(items.map((item) => [item.id, item]));
    expect(byId.get('media.openFile')?.enabled).toBe(true);
    expect(byId.get('media.convert')?.enabled).toBe(false);
    expect(byId.get('media.convert')?.disabledReason).toBe('Open media first');
    expect(byId.get('help.shortcuts')?.enabled).toBe(true);
    for (const item of items) {
      if (!item.enabled) expect(item.disabledReason).toBeTruthy();
    }
  });

  test('full state enables track/disc/network items', () => {
    const items = evaluateMenus({
      hasMedia: true,
      playing: true,
      audioTracks: 2,
      videoTracks: 1,
      subtitleTracks: 3,
      queueLength: 5,
      isDisc: true,
      isNetwork: true,
    });
    expect(items.every((item) => item.enabled)).toBe(true);
  });

  test('junk state normalises, search folds', () => {
    expect(normaliseMenuState({ audioTracks: -2, queueLength: Number.NaN }).audioTracks).toBe(0);
    expect(searchMenuItems('snapshot').map((item) => item.id)).toContain('video.snapshot');
    expect(searchMenuItems('').length).toBe(VIDEO_MENU_ITEMS.length);
    expect(searchMenuItems('zzzz')).toEqual([]);
  });
});
