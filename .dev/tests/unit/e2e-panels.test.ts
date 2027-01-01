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

  test('the one Settings app probes its unified nav content', () => {
    const byId = new Map(E2E_PANELS.map((panel) => [panel.id, panel]));
    // Profiles & themes was an Appearance-only view; inside the one
    // Settings app its nav label proves the unified app rendered, not
    // just its title in the shell. No separate appearance/layout apps.
    expect(byId.get('settings')?.probe).toBe('Profiles & themes');
    expect(byId.has('appearance' as never)).toBe(false);
    expect(byId.has('layout' as never)).toBe(false);
  });
});
