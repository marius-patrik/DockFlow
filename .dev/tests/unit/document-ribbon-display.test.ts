import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_RIBBON_DISPLAY_MODE,
  nextRibbonDisplayMode,
  normalizeRibbonDisplayMode,
  RIBBON_DISPLAY_MODES,
  resolveRibbonVisibility,
  toggleRibbonCollapsed,
} from '../../../packages/client/src/lib/document/ribbon-display';

describe('document ribbon display options (§1)', () => {
  test('catalogue is the three Word modes, defaulting to tabs and commands', () => {
    expect(RIBBON_DISPLAY_MODES).toEqual(['auto-hide', 'show-tabs', 'show-tabs-and-commands']);
    expect(DEFAULT_RIBBON_DISPLAY_MODE).toBe('show-tabs-and-commands');
  });

  test('normalize accepts ids and aliases, junk falls back to the default', () => {
    expect(normalizeRibbonDisplayMode('auto-hide')).toBe('auto-hide');
    expect(normalizeRibbonDisplayMode(' AutoHide ')).toBe('auto-hide');
    expect(normalizeRibbonDisplayMode('collapsed')).toBe('show-tabs');
    expect(normalizeRibbonDisplayMode('full')).toBe('show-tabs-and-commands');
    expect(normalizeRibbonDisplayMode('nonsense')).toBe('show-tabs-and-commands');
    expect(normalizeRibbonDisplayMode(null)).toBe('show-tabs-and-commands');
    expect(normalizeRibbonDisplayMode(42)).toBe('show-tabs-and-commands');
    expect(normalizeRibbonDisplayMode({ mode: 'auto-hide' })).toBe('show-tabs-and-commands');
  });

  test('auto-hide shows nothing until revealed, then both rows as overlay', () => {
    expect(resolveRibbonVisibility('auto-hide')).toEqual({
      tabsVisible: false,
      commandsVisible: false,
      overlay: false,
    });
    for (const state of [
      { pointerRevealing: true },
      { tabActivated: true },
      { commandFocus: true },
    ]) {
      expect(resolveRibbonVisibility('auto-hide', state)).toEqual({
        tabsVisible: true,
        commandsVisible: true,
        overlay: true,
      });
    }
  });

  test('show-tabs keeps tabs, reveals commands as overlay on activation or focus', () => {
    expect(resolveRibbonVisibility('show-tabs')).toEqual({
      tabsVisible: true,
      commandsVisible: false,
      overlay: false,
    });
    // Pointer alone does not expand a tabs-only ribbon.
    expect(resolveRibbonVisibility('show-tabs', { pointerRevealing: true })).toEqual({
      tabsVisible: true,
      commandsVisible: false,
      overlay: false,
    });
    expect(resolveRibbonVisibility('show-tabs', { tabActivated: true })).toEqual({
      tabsVisible: true,
      commandsVisible: true,
      overlay: true,
    });
    expect(resolveRibbonVisibility('show-tabs', { commandFocus: true })).toEqual({
      tabsVisible: true,
      commandsVisible: true,
      overlay: true,
    });
  });

  test('show-tabs-and-commands always shows both in flow', () => {
    for (const state of [{}, { pointerRevealing: true }, { tabActivated: true }]) {
      expect(resolveRibbonVisibility('show-tabs-and-commands', state)).toEqual({
        tabsVisible: true,
        commandsVisible: true,
        overlay: false,
      });
    }
  });

  test('cycling wraps in both directions and visits every mode', () => {
    expect(nextRibbonDisplayMode('auto-hide')).toBe('show-tabs');
    expect(nextRibbonDisplayMode('show-tabs')).toBe('show-tabs-and-commands');
    expect(nextRibbonDisplayMode('show-tabs-and-commands')).toBe('auto-hide');
    expect(nextRibbonDisplayMode('auto-hide', -1)).toBe('show-tabs-and-commands');
    let mode = DEFAULT_RIBBON_DISPLAY_MODE;
    const visited = new Set<string>();
    for (let i = 0; i < RIBBON_DISPLAY_MODES.length; i += 1) {
      visited.add(mode);
      mode = nextRibbonDisplayMode(mode);
    }
    expect(visited.size).toBe(RIBBON_DISPLAY_MODES.length);
    expect(mode).toBe(DEFAULT_RIBBON_DISPLAY_MODE);
  });

  test('Ctrl+F1 toggle collapses full to tabs and expands the rest to full', () => {
    expect(toggleRibbonCollapsed('show-tabs-and-commands')).toBe('show-tabs');
    expect(toggleRibbonCollapsed('show-tabs')).toBe('show-tabs-and-commands');
    expect(toggleRibbonCollapsed('auto-hide')).toBe('show-tabs-and-commands');
    expect(toggleRibbonCollapsed(toggleRibbonCollapsed('show-tabs-and-commands'))).toBe(
      'show-tabs-and-commands',
    );
  });
});
