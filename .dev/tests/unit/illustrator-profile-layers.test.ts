import { describe, expect, test } from 'bun:test';
import { applyIllustratorProfileLayers } from '@dockflow/plugin-vector/functions/illustrator/apply-illustrator-profile-layers';
import { exportIllustratorProfile } from '@dockflow/plugin-vector/functions/illustrator/export-illustrator-profile';
import { illustratorProfileLayerFromSettings } from '@dockflow/plugin-vector/functions/illustrator/illustrator-profile-layer-from-settings';
import { mergeIllustratorProfileLayers } from '@dockflow/plugin-vector/functions/illustrator/merge-illustrator-profile-layers';
import { moveIllustratorProfileLayer } from '@dockflow/plugin-vector/functions/illustrator/move-illustrator-profile-layer';
import { parseIllustratorProfile } from '@dockflow/plugin-vector/functions/illustrator/parse-illustrator-profile';
import {
  defaultIllustratorWorkspaceSettings,
  parseIllustratorWorkspaceSettings,
} from '@dockflow/plugin-vector/functions/illustrator/workspace-settings';
import type { IllustratorProfileLayer } from '@dockflow/plugin-vector/functions/illustrator/workspace-settings-types';

const layer = (
  id: string,
  settings: IllustratorProfileLayer['settings'],
  enabled = true,
): IllustratorProfileLayer => ({ id, name: id, enabled, settings });

describe('Illustrator profile layers', () => {
  test('synced record parses layers junk-tolerantly, legacy records get an empty stack', () => {
    const parsed = parseIllustratorWorkspaceSettings({
      presetId: 'typography',
      profileLayers: [
        { name: 'Print', settings: { preferences: { general: { keyboardIncrement: 4 } } } },
        { name: 'Print', settings: { toolsMode: 'advanced' } },
        { name: '', settings: { toolsMode: 'advanced' } },
        { name: 'Empty', settings: { bogus: true } },
        'junk',
        { id: 'off', name: 'Off', enabled: false, settings: { toolbarColumns: 2 } },
      ],
    });
    expect(parsed?.profileLayers.map((entry) => entry.id)).toEqual(['print', 'print-2', 'off']);
    expect(parsed?.profileLayers[0]?.settings.preferences?.general?.keyboardIncrement).toBe(4);
    expect(parsed?.profileLayers[2]?.enabled).toBe(false);
    expect(parseIllustratorWorkspaceSettings({ presetId: 'web' })?.profileLayers).toEqual([]);
  });

  test('apply merges enabled layers in stack order, later layers win per field', () => {
    const base = defaultIllustratorWorkspaceSettings();
    base.custom = [
      {
        id: 'custom-a',
        label: 'A',
        sidebarTabs: ['layers'],
        tools: 'basic',
        toolbarColumns: 1,
        touch: false,
        custom: true,
        shortcuts: {},
        customToolbar: [],
      },
    ];
    const applied = applyIllustratorProfileLayers(base, [
      layer('first', {
        presetId: 'layout',
        shortcuts: { 'tool.selection': 'q' },
        preferences: { general: { keyboardIncrement: 2, toolTips: false } },
        custom: [{ ...base.custom[0]!, label: 'A2' }],
      }),
      layer('disabled', { preferences: { general: { keyboardIncrement: 9 } } }, false),
      layer('last', {
        preferences: { general: { keyboardIncrement: 7 } },
        toolbarColumns: 2,
        toolsMode: 'advanced',
      }),
    ]);
    expect(applied.presetId).toBe('layout');
    expect(applied.shortcuts['tool.selection']).toBe('q');
    expect(applied.preferences.general.keyboardIncrement).toBe(7);
    // Untouched by the later layer: the earlier layer's field survives.
    expect(applied.preferences.general.toolTips).toBe(false);
    expect(applied.custom.map((workspace) => workspace.label)).toEqual(['A2']);
    expect(applied.toolbarColumns).toBe(2);
    expect(applied.toolsMode).toBe('advanced');
    // Applying the same stack to its own result is a fixed point.
    const stack = [
      layer('first', { preferences: { general: { keyboardIncrement: 2 } } }),
      layer('last', { preferences: { general: { keyboardIncrement: 7 } } }),
    ];
    const once = applyIllustratorProfileLayers(base, stack);
    expect(applyIllustratorProfileLayers(once, stack)).toEqual(once);
  });

  test('saving a layer captures only the chosen scope with a unique id', () => {
    const settings = defaultIllustratorWorkspaceSettings();
    settings.preferences.general.keyboardIncrement = 3;
    const existing = [layer('print-setup', { toolsMode: 'advanced' })];
    const saved = illustratorProfileLayerFromSettings(
      settings,
      'Print setup',
      'preferences',
      existing,
    );
    expect(saved.id).toBe('print-setup-2');
    expect(Object.keys(saved.settings)).toEqual(['preferences']);
    expect(saved.settings.preferences?.general?.keyboardIncrement).toBe(3);
    const workspace = illustratorProfileLayerFromSettings(settings, 'Layout', 'workspace', []);
    expect(Object.keys(workspace.settings).sort()).toEqual([
      'custom',
      'presetId',
      'toolbarColumns',
      'toolsMode',
    ]);
  });

  test('profile file exports versioned JSON and imports back, junk reads as null', () => {
    const settings = defaultIllustratorWorkspaceSettings();
    settings.presetId = 'painting';
    settings.profileLayers = [
      layer('base', { preferences: { general: { keyboardIncrement: 2 } } }),
      layer('top', { shortcuts: { 'tool.pen': 'shift+p' } }, false),
    ];
    const file = exportIllustratorProfile(settings, 'Studio');
    const parsedFile = JSON.parse(file) as { kind: string; version: number };
    expect(parsedFile.kind).toBe('dockflow-illustrator-profile');
    expect(parsedFile.version).toBe(1);
    const imported = parseIllustratorProfile(file);
    expect(imported?.name).toBe('Studio');
    expect(imported?.settings.presetId).toBe('painting');
    expect(imported?.settings.profileLayers).toEqual(settings.profileLayers);
    // Bare synced-settings objects import too; junk does not.
    expect(parseIllustratorProfile(JSON.stringify({ presetId: 'web' }))?.settings.presetId).toBe(
      'web',
    );
    expect(parseIllustratorProfile('not json')).toBeNull();
    expect(parseIllustratorProfile(JSON.stringify({ kind: 'other', version: 1 }))).toBeNull();
    expect(
      parseIllustratorProfile(
        JSON.stringify({ kind: 'dockflow-illustrator-profile', version: 2, settings: {} }),
      ),
    ).toBeNull();
    expect(parseIllustratorProfile(JSON.stringify({ unrelated: true }))).toBeNull();
  });

  test('import merge replaces by id in place and appends new layers; move reorders the stack', () => {
    const existing = [layer('a', { toolsMode: 'basic' }), layer('b', { toolsMode: 'advanced' })];
    const merged = mergeIllustratorProfileLayers(existing, [
      layer('b', { toolbarColumns: 2 }),
      layer('c', { presetId: 'web' }),
    ]);
    expect(merged.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
    expect(merged[1]?.settings).toEqual({ toolbarColumns: 2 });
    expect(moveIllustratorProfileLayer(merged, 'c', -1).map((entry) => entry.id)).toEqual([
      'a',
      'c',
      'b',
    ]);
    expect(moveIllustratorProfileLayer(merged, 'a', -1)).toEqual(merged);
    expect(moveIllustratorProfileLayer(merged, 'missing', 1)).toEqual(merged);
  });
});
