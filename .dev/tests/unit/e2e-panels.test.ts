import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { E2E_PANELS } from '../../scripts/e2e-panels';
import { tsStructure } from '../../scripts/ts-structure';

describe('e2e signed-in panel coverage', () => {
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

  test('the one Settings app probes its unified nav content', () => {
    const byId = new Map(E2E_PANELS.map((panel) => [panel.id, panel]));
    // Profiles & themes was an Appearance-only view; inside the one
    // Settings app its nav label proves the unified app rendered, not
    // just its title in the shell. No separate appearance/layout apps.
    expect(byId.get('settings')?.probe).toBe('Profiles & themes');
    expect([...byId.keys()]).not.toContain('appearance');
    expect([...byId.keys()]).not.toContain('layout');
  });
});
