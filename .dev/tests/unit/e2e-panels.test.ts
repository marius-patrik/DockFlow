import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { PANEL_IDS } from '../../../packages/lib/src/panel-ids';
import { E2E_PANELS } from '../../scripts/e2e-panels';
import { tsStructure } from '../../scripts/ts-structure';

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

  test('auth-gated plugin panels register their host before loading', () => {
    // Without host registration the plugin session hook reads the
    // signed-out default and the panel renders SignInRequired even
    // for a signed-in user (CAD/Slide/3D and Source Control shipped
    // that way; the sidebar loader registered the git host, the
    // panel-registry loader did not).
    const registry = tsStructure(
      readFileSync('packages/client/src/lib/layout/panel-registry.ts', 'utf8'),
    );
    for (const host of ['cad', 'slide', '3d', 'git']) {
      expect(registry.stringLiterals).toContain(`@/store/register-${host}-host`);
    }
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
