import { describe, expect, test } from 'bun:test';
import { decideWorkspaceLayoutSync } from '@dockflow/plugin-3d/functions/decide-workspace-layout-sync';
import { extractWorkspaceLayout } from '@dockflow/plugin-3d/functions/extract-workspace-layout';
import { parseBlenderLayoutSettings } from '@dockflow/plugin-3d/functions/layout-settings';
<<<<<<< HEAD
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import { parseBlenderWorkspaceLayout } from '@dockflow/plugin-3d/functions/workspace-layout-settings';
import {
  defaultWorkspaces,
  restoreLayout,
  serializeLayout,
} from '@dockflow/plugin-3d/functions/workspaces';
=======
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types/part-04';
import { parseBlenderWorkspaceLayout } from '@dockflow/plugin-3d/functions/workspace-layout-settings';
import { restoreLayout, serializeLayout } from '@dockflow/plugin-3d/functions/workspaces';
import { defaultWorkspaces } from '@dockflow/plugin-3d/functions/workspaces/default-workspaces';
>>>>>>> origin/agent/fix-final-devtools
import { adoptUnscopedSimulationSetups } from '@dockflow/plugin-pcb/functions/adopt-unscoped-simulation-setups';
import { parseCalculatorSetups } from '@dockflow/plugin-pcb/functions/calculator-setups';
import { mergeSimulationSetups } from '@dockflow/plugin-pcb/functions/merge-simulation-setups';
import { parseSimulationSetups } from '@dockflow/plugin-pcb/functions/simulation-setups';
import {
  parseSimulationSetupsByProject,
  UNSCOPED_SIMULATION_SETUPS_KEY,
} from '@dockflow/plugin-pcb/functions/simulation-setups-by-project';
import { parseSimulationSetupsInProjectFile } from '@dockflow/plugin-pcb/functions/simulation-setups-project-file-settings';
import { parseView3dPresentation } from '@dockflow/plugin-pcb/functions/view3d-presentation-settings';
import { withSimulationSetupsForProject } from '@dockflow/plugin-pcb/functions/with-simulation-setups-for-project';
import { parseZoneRefillPolicy } from '@dockflow/plugin-pcb/functions/zone-refill-policy-settings';
import { parseIllustratorWorkspaceSettings } from '@dockflow/plugin-vector/functions/illustrator/workspace-settings';
import { resolveSyncedValue } from '@/lib/profile-sync/resolve-synced-value';
import { SYNCED_SETTING_KEYS } from '@/lib/profile-sync/synced-setting-keys';
import { mergeWithDefaults } from '@/lib/settings';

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
      analysis: { kind: 'op' as const },
      models: [],
      probes: [{ kind: 'voltage' as const, net: 'OUT' }],
      optionsPreset: 'default' as const,
      directives: [],
    };
    expect(parseSimulationSetups([setup])).toEqual([setup]);
    expect(parseSimulationSetups([{ ...setup, name: '' }])).toBeNull();
    expect(parseSimulationSetups({ setups: [setup] })).toBeNull();
  });

  test('KiCad simulation setups scope per project with unscoped adoption', () => {
    const setup = (name: string) => ({
      name,
      analysis: { kind: 'op' as const },
      models: [],
      probes: [],
      optionsPreset: 'default' as const,
      directives: [],
    });
    // Per-project map round-trips; a corrupt bucket rejects the map.
    expect(
      parseSimulationSetupsByProject({ 'project-a': [setup('A')], 'project-b': [setup('B')] }),
    ).toEqual({ 'project-a': [setup('A')], 'project-b': [setup('B')] });
    expect(parseSimulationSetupsByProject({ 'project-a': [{ name: '' }] })).toBeNull();
    expect(parseSimulationSetupsByProject('project-a')).toBeNull();
    // Pre-scoping account-global list parses into the unscoped bucket.
    const legacy = parseSimulationSetupsByProject([setup('Legacy'), setup('Shared')]);
    expect(legacy).toEqual({
      [UNSCOPED_SIMULATION_SETUPS_KEY]: [setup('Legacy'), setup('Shared')],
    });
    // First project opened adopts the bucket; its own setups win
    // name collisions and no unscoped copy remains for other projects.
    const adopted = adoptUnscopedSimulationSetups(
      { ...legacy, 'project-a': [{ ...setup('Shared'), directives: ['.ic v(OUT)=0'] }] },
      'project-a',
    );
    expect(adopted).toEqual({
      'project-a': [setup('Legacy'), { ...setup('Shared'), directives: ['.ic v(OUT)=0'] }],
    });
    expect(adoptUnscopedSimulationSetups(adopted, 'project-b')).toEqual(adopted);
    // Saving under one project preserves the others; empty removes.
    const saved = withSimulationSetupsForProject(adopted, 'project-b', [setup('B')]);
    expect(saved).toEqual({
      'project-a': [setup('Legacy'), { ...setup('Shared'), directives: ['.ic v(OUT)=0'] }],
      'project-b': [setup('B')],
    });
    expect(withSimulationSetupsForProject(saved, 'project-b', [])).toEqual(adopted);
  });

  test('KiCad project-file setups merge by name and toggle validates', () => {
    const setup = (name: string, directive: string) => ({
      name,
      analysis: { kind: 'op' as const },
      models: [],
      probes: [],
      optionsPreset: 'default' as const,
      directives: [directive],
    });
    // Import adoption: file setups win name collisions in place,
    // account-only setups survive, new file setups append.
    expect(
      mergeSimulationSetups(
        [setup('Shared', '.temp 25'), setup('Account only', '.temp 40')],
        [setup('Shared', '.temp 85'), setup('From file', '.temp 60')],
      ),
    ).toEqual([
      setup('Shared', '.temp 85'),
      setup('Account only', '.temp 40'),
      setup('From file', '.temp 60'),
    ]);
    expect(parseSimulationSetupsInProjectFile(true)).toBe(true);
    expect(parseSimulationSetupsInProjectFile(false)).toBe(false);
    expect(parseSimulationSetupsInProjectFile('yes')).toBeNull();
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
        knifeCutThrough: true,
        knifeSnap: 'midpoint',
        knifeAngleSnap: true,
        restoreWorkspaceOnOpen: false,
      }),
    ).toEqual({
      gizmoMode: 'rotate',
      editSelectMode: 'edge',
      rendererKind: 'webgl',
      knifeCutThrough: true,
      knifeSnap: 'midpoint',
      knifeAngleSnap: true,
      restoreWorkspaceOnOpen: false,
    });
    // Values synced before the knife settings existed keep defaults.
    expect(parseBlenderLayoutSettings({ gizmoMode: 'spin', knifeSnap: 'grid' })).toEqual({
      gizmoMode: 'translate',
      editSelectMode: 'face',
      rendererKind: 'webgpu',
      knifeCutThrough: false,
      knifeSnap: 'none',
      knifeAngleSnap: false,
      // Records synced before the toggle existed restore by default.
      restoreWorkspaceOnOpen: true,
    });
    expect(parseBlenderLayoutSettings(null)).toBeNull();
  });

  test('KiCad zone refill policy validates shape and defaults', () => {
    expect(parseZoneRefillPolicy({ refillOnSave: true, refillOnExport: false })).toEqual({
      refillOnSave: true,
      refillOnExport: false,
    });
    expect(parseZoneRefillPolicy({})).toEqual({ refillOnSave: false, refillOnExport: true });
    expect(parseZoneRefillPolicy('always')).toBeNull();
    expect(parseZoneRefillPolicy(null)).toBeNull();
  });

  test('KiCad 3D presentation clamps synced values and rejects junk', () => {
    const parsed = parseView3dPresentation({
      mode: 'fast',
      lightIntensity: 99,
      background: '#112233',
      shadows: false,
    });
    expect(parsed?.mode).toBe('fast');
    expect(parsed?.lightIntensity).toBe(3);
    expect(parsed?.background).toBe('#112233');
    expect(parsed?.shadows).toBe(false);
    expect(parseView3dPresentation([1, 2])).toBeNull();
    expect(parseView3dPresentation(null)).toBeNull();
  });

  test('Blender workspace layout parses canonical, rejects empty/corrupt copies', () => {
    const state = defaultWorkspaces();
    state.activeWorkspaceId = 'sculpting';
    state.favouritesMode = 'sculpt';
    state.preferences.fontSize = 99;
    state.revision = 7;
    const parsed = parseBlenderWorkspaceLayout(state);
    expect(parsed?.activeWorkspaceId).toBe('sculpting');
    expect(parsed?.favouritesMode).toBe('sculpt');
    expect(parsed?.preferences.fontSize).toBe(32);
    expect(parsed?.revision).toBe(7);
    expect(parsed?.workspaces.length).toBe(state.workspaces.length);
    expect(parsed?.workspaces[0]?.areas.length).toBeGreaterThan(0);
    // A copy with no workspaces never masks a good mirror.
    expect(parseBlenderWorkspaceLayout({ workspaces: [] })).toBeNull();
    expect(parseBlenderWorkspaceLayout('layout')).toBeNull();
    expect(parseBlenderWorkspaceLayout(null)).toBeNull();
  });

  test('Blender workspace layout extraction drops scene/session state', () => {
    const document = {
      objects: [],
      workspaces: defaultWorkspaces(),
    } as unknown as BlenderSceneDocument;
    const layout = extractWorkspaceLayout(document);
    expect(layout?.activeWorkspaceId).toBe('layout');
    expect(layout && 'studioLights' in layout).toBe(false);
    expect(layout && 'status' in layout).toBe(false);
    expect(layout && 'history' in layout).toBe(false);
    expect(extractWorkspaceLayout({ objects: [] } as unknown as BlenderSceneDocument)).toBeNull();
  });

  test('Blender workspace restore decision: seed, restore, scene-newer, frozen', () => {
    const synced = parseBlenderWorkspaceLayout({ ...defaultWorkspaces(), revision: 5 });
    const olderScene = parseBlenderWorkspaceLayout({
      ...defaultWorkspaces(),
      revision: 2,
      activeWorkspaceId: 'sculpting',
    });
    const newerScene = parseBlenderWorkspaceLayout({
      ...defaultWorkspaces(),
      revision: 9,
      activeWorkspaceId: 'sculpting',
    });
    const sameScene = parseBlenderWorkspaceLayout({ ...defaultWorkspaces(), revision: 3 });
    expect(synced && olderScene && newerScene && sameScene).toBeTruthy();
    if (!synced || !olderScene || !newerScene || !sameScene) return;
    expect(
      decideWorkspaceLayoutSync({ synced: null, scene: olderScene, restoreOnOpen: true }),
    ).toEqual({
      action: 'seed',
      syncBack: true,
    });
    expect(decideWorkspaceLayoutSync({ synced, scene: olderScene, restoreOnOpen: true })).toEqual({
      action: 'restore',
      syncBack: true,
    });
    expect(decideWorkspaceLayoutSync({ synced, scene: null, restoreOnOpen: true })).toEqual({
      action: 'restore',
      syncBack: true,
    });
    // Edited while the panel was closed: scene wins, writes back.
    expect(decideWorkspaceLayoutSync({ synced, scene: newerScene, restoreOnOpen: true })).toEqual({
      action: 'scene-newer',
      syncBack: true,
    });
    expect(decideWorkspaceLayoutSync({ synced, scene: sameScene, restoreOnOpen: true })).toEqual({
      action: 'in-sync',
      syncBack: true,
    });
    // Toggle off freezes the account layout: no restore, no write-back.
    expect(decideWorkspaceLayoutSync({ synced, scene: olderScene, restoreOnOpen: false })).toEqual({
      action: 'keep-scene',
      syncBack: false,
    });
  });

  test('Blender layout serialize/restore round-trips favourites mode', () => {
    const state = defaultWorkspaces();
    state.activeWorkspaceId = 'shading';
    state.favouritesMode = 'paint';
    const target = {
      objects: [],
      workspaces: defaultWorkspaces(),
    } as unknown as BlenderSceneDocument;
    const result = restoreLayout(target, serializeLayout(state));
    expect(result.ok).toBe(true);
    expect(target.workspaces?.activeWorkspaceId).toBe('shading');
    expect(target.workspaces?.favouritesMode).toBe('paint');
  });
});
