import { describe, expect, test } from 'bun:test';
import { parseBlenderLayoutSettings } from '@/lib/blender/layout-settings';
import { parseIllustratorWorkspaceSettings } from '@/lib/illustrator/workspace-settings';
import { parseCalculatorSetups } from '@/lib/kicad/calculator-setups';
import { parseSimulationSetups } from '@/lib/kicad/simulation-setups';
import { resolveSyncedValue } from '@/lib/profile-sync/resolve-synced-value';
import { SYNCED_SETTING_KEYS } from '@/lib/profile-sync/synced-setting-keys';
import { mergeWithDefaults } from '@/lib/settings-values';

describe('per-account synced panel state', () => {
  test('synced keys survive the settings merge (Postgres record round-trip)', () => {
    const stored = Object.fromEntries(SYNCED_SETTING_KEYS.map((key) => [key, { marker: key }]));
    const merged = mergeWithDefaults(stored);
    for (const key of SYNCED_SETTING_KEYS) {
      expect(merged[key]).toEqual({ marker: key });
    }
  });

  test('settings record wins over the mirror; mirror migrates when settings are empty', () => {
    const parse = (value: unknown) =>
      value && typeof value === 'object' ? (value as { n: number }) : null;
    expect(resolveSyncedValue({ n: 1 }, JSON.stringify({ n: 2 }), parse)).toEqual({
      value: { n: 1 },
      source: 'settings',
    });
    expect(resolveSyncedValue(undefined, JSON.stringify({ n: 2 }), parse)).toEqual({
      value: { n: 2 },
      source: 'mirror',
    });
    expect(resolveSyncedValue({ bad: true }, '{corrupt', () => null)).toEqual({
      value: null,
      source: 'none',
    });
  });

  test('KiCad calculator setups validate field values', () => {
    expect(parseCalculatorSetups({ 'track-width': { currentA: '2' } })).toEqual({
      'track-width': { currentA: '2' },
    });
    expect(parseCalculatorSetups({ 'track-width': { currentA: 2 } })).toBeNull();
    expect(parseCalculatorSetups(['track-width'])).toBeNull();
  });

  test('KiCad simulation setups validate entry shape', () => {
    const setup = {
      name: 'Setup 1',
      analysis: { kind: 'op' },
      models: [],
      probes: [{ kind: 'voltage', net: 'OUT' }],
      optionsPreset: 'default',
      directives: [],
    };
    expect(parseSimulationSetups([setup])).toEqual([setup]);
    expect(parseSimulationSetups([{ ...setup, name: '' }])).toBeNull();
    expect(parseSimulationSetups({ setups: [setup] })).toBeNull();
  });

  test('Illustrator workspace settings normalise preferences and modes', () => {
    const parsed = parseIllustratorWorkspaceSettings({
      presetId: 'typography',
      custom: [],
      shortcuts: { 'tool.selection': 'q', bogus: 3 },
      preferences: { general: { keyboardIncrement: 5 } },
      toolbarColumns: 2,
      toolsMode: 'advanced',
    });
    expect(parsed?.presetId).toBe('typography');
    expect(parsed?.shortcuts['tool.selection']).toBe('q');
    expect(parsed?.preferences.general.keyboardIncrement).toBe(5);
    expect(parsed?.toolbarColumns).toBe(2);
    expect(parsed?.toolsMode).toBe('advanced');
    expect(parseIllustratorWorkspaceSettings('essentials')).toBeNull();
  });

  test('Blender layout subset validates modes and falls back per field', () => {
    expect(
      parseBlenderLayoutSettings({
        gizmoMode: 'rotate',
        editSelectMode: 'edge',
        rendererKind: 'webgl',
      }),
    ).toEqual({ gizmoMode: 'rotate', editSelectMode: 'edge', rendererKind: 'webgl' });
    expect(parseBlenderLayoutSettings({ gizmoMode: 'spin' })).toEqual({
      gizmoMode: 'translate',
      editSelectMode: 'face',
      rendererKind: 'webgpu',
    });
    expect(parseBlenderLayoutSettings(null)).toBeNull();
  });
});
