import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { E2E_PANELS } from '../../scripts/e2e-panels';

describe('e2e signed-in panel coverage', () => {
  test('covers every registered panel exactly once', () => {
    const registry = readFileSync('src/lib/layout/panel-registry.ts', 'utf8');
    const block = registry.match(/export const PANEL_IDS = \[([\s\S]*?)\] as const/);
    const registered = [...(block?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
    expect(registered.length).toBeGreaterThan(0);
    expect(E2E_PANELS.map((panel) => panel.id).sort()).toEqual([...registered].sort());
  });

  test('every panel has a clickable title and a render probe', () => {
    for (const panel of E2E_PANELS) {
      expect(panel.title.length).toBeGreaterThan(0);
      expect(panel.probe.length).toBeGreaterThan(0);
    }
    expect(new Set(E2E_PANELS.map((panel) => panel.title)).size).toBe(E2E_PANELS.length);
  });
});
