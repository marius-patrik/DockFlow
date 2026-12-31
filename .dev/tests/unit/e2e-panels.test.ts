import { describe, expect, test } from 'bun:test';
import { PANEL_IDS } from '../../../packages/lib/src/panel-ids';
import { E2E_PANELS } from '../../scripts/e2e-panels';

describe('e2e signed-in panel coverage', () => {
  test('covers every registered panel exactly once', () => {
    expect(E2E_PANELS.map((panel) => panel.id).sort()).toEqual([...PANEL_IDS].sort());
  });

  test('every panel has a clickable title and a render probe', () => {
    for (const panel of E2E_PANELS) {
      expect(panel.title.length).toBeGreaterThan(0);
      expect(panel.probe.length).toBeGreaterThan(0);
    }
    expect(new Set(E2E_PANELS.map((panel) => panel.title)).size).toBe(E2E_PANELS.length);
  });

  test('Preferences and Appearance probe surface-owned nav content', () => {
    const byId = new Map(E2E_PANELS.map((panel) => [panel.id, panel]));
    // Keybindings is a Preferences view, Profiles & themes an Appearance
    // view (settings-surface partition): each probe proves that surface
    // rendered its own nav, not just its title in the shell.
    expect(byId.get('settings')?.probe).toBe('Keybindings');
    expect(byId.get('appearance')?.probe).toBe('Profiles & themes');
  });
});
