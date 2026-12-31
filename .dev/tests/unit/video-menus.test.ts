import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { evaluateMenus } from '../../../packages/client/src/lib/evaluate-menus';
import { normaliseMenuState } from '../../../packages/client/src/lib/normalise-menu-state';
import { searchMenuItems } from '../../../packages/client/src/lib/search-menu-items';
import { VIDEO_HOTKEYS } from '../../../packages/client/src/lib/video-hotkeys';
import {
  VIDEO_MENU_COMMAND_ACTIONS,
  VIDEO_MENU_ITEMS,
  VIDEO_MENUS,
  videoMenuCommandPlan,
} from '../../../packages/client/src/lib/video-menus';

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

  test('every menu item is a real command plan (#1819)', () => {
    const hotkeyIds = new Set(VIDEO_HOTKEYS.map((hotkey) => hotkey.commandId));
    const overlap = VIDEO_MENU_ITEMS.filter((item) => hotkeyIds.has(item.commandId));
    // Seven menu commands already exist as hotkeys; the other fifty
    // register from the menu catalogue in the Video panel.
    expect(overlap.map((item) => item.commandId).sort()).toEqual([
      'video.abLoop',
      'video.fullscreen',
      'video.goToTime',
      'video.mute',
      'video.playPause',
      'video.snapshot',
      'video.volumeUp',
    ]);
    expect(VIDEO_MENU_ITEMS.length - overlap.length).toBe(50);
    expect(new Set(VIDEO_MENU_ITEMS.map((item) => item.commandId)).size).toBe(
      VIDEO_MENU_ITEMS.length,
    );
    for (const item of VIDEO_MENU_ITEMS) {
      const plan = videoMenuCommandPlan(item);
      if (item.commandId === 'video.quit') expect(plan).toEqual({ kind: 'close' });
      else if (VIDEO_MENU_COMMAND_ACTIONS[item.commandId]) {
        expect(plan).toEqual({
          kind: 'action',
          action: VIDEO_MENU_COMMAND_ACTIONS[item.commandId]!,
        });
      } else {
        expect(plan).toEqual({ kind: 'reveal', section: item.section });
      }
    }
    // Every reveal target has a real anchor in the sidebar/transport,
    // so no menu command scrolls to nothing.
    const anchors = new Set(
      [
        'packages/client/src/components/video/VideoLibrarySidebar.tsx',
        'packages/client/src/components/video/VideoTransport.tsx',
      ].flatMap((file) =>
        [...readFileSync(file, 'utf8').matchAll(/data-video-section="([^"]+)"/g)].map(
          (match) => match[1]!,
        ),
      ),
    );
    for (const item of VIDEO_MENU_ITEMS) {
      const plan = videoMenuCommandPlan(item);
      if (plan.kind === 'reveal') expect(anchors.has(plan.section)).toBe(true);
    }
  });
});
