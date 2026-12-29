import { describe, expect, test } from 'bun:test';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';
import {
  activeWorkspace,
  exportTheme,
  fuzzyScore,
  importTheme,
  normalizeWorkspaces,
  propertiesTabsFor,
  restoreLayout,
  searchMenus,
  serializeLayout,
  tooltipFor,
  WORKSPACES_CATALOGUE,
  workspacesReadout,
} from '../../../packages/client/src/lib/blender/workspaces';
import { applyWorkspacesOperator } from '../../../packages/client/src/lib/blender/workspaces-operators';

describe('blender workspaces', () => {
  test('normalize seeds 15 built-in workspaces and repairs junk', () => {
    const document = defaultSceneDocument();
    const state = normalizeWorkspaces(document);
    expect(state.workspaces.length).toBe(15);
    expect(state.workspaces.map((w) => w.name)).toContain('Geometry Nodes');
    expect(state.workspaces.map((w) => w.name)).toContain('Video Editing');
    expect(activeWorkspace(state).name).toBe('Layout');
    expect(WORKSPACES_CATALOGUE.editorTypes.length).toBe(23);
    expect(WORKSPACES_CATALOGUE.propertiesTabs.length).toBe(14);
    expect(WORKSPACES_CATALOGUE.operators.length).toBe(36);

    document.workspaces = {
      workspaces: [
        { id: 'x', name: 'X', areas: [{ id: 'a', type: 'bogus', x: 5, width: 0 }] },
        { id: 'x', name: 'Y', areas: [] },
      ],
      activeWorkspaceId: 'missing',
      preferences: { resolutionScale: 99, fontSize: 1, system: { undoSteps: 9999 } },
      theme: { name: 't', colors: { 'ui.background': '#ABCDEF', bad: 'red' } },
    } as never;
    const repaired = normalizeWorkspaces(document);
    expect(repaired.workspaces[0]?.areas[0]?.type).toBe('viewport3d');
    expect(repaired.workspaces[0]?.areas[0]?.x).toBe(0.99);
    expect(repaired.workspaces[1]?.id).not.toBe('x');
    expect(repaired.activeWorkspaceId).toBe('x');
    expect(repaired.preferences.resolutionScale).toBe(4);
    expect(repaired.preferences.fontSize).toBe(8);
    expect(repaired.preferences.system.undoSteps).toBe(256);
    expect(repaired.theme.colors['ui.background']).toBe('#abcdef');
    expect(repaired.theme.colors.bad).toBeUndefined();
  });

  test('workspace CRUD, reorder, pin and add-on filter', () => {
    const document = defaultSceneDocument();
    applyWorkspacesOperator(document, { operator: 'activateWorkspace', workspaceId: 'shading' });
    expect(activeWorkspace(normalizeWorkspaces(document)).name).toBe('Shading');
    applyWorkspacesOperator(document, { operator: 'addWorkspace', name: 'Mine' });
    const state = normalizeWorkspaces(document);
    expect(state.workspaces.length).toBe(16);
    expect(activeWorkspace(state).name).toBe('Mine');
    applyWorkspacesOperator(document, { operator: 'duplicateWorkspace' });
    expect(normalizeWorkspaces(document).workspaces.length).toBe(17);
    applyWorkspacesOperator(document, { operator: 'renameWorkspace', name: 'Renamed' });
    expect(activeWorkspace(normalizeWorkspaces(document)).name).toBe('Renamed');
    applyWorkspacesOperator(document, { operator: 'reorderWorkspace', index: 0 });
    expect(normalizeWorkspaces(document).workspaces[0]?.name).toBe('Renamed');
    applyWorkspacesOperator(document, { operator: 'pinScene', name: 'Scene.001' });
    expect(activeWorkspace(normalizeWorkspaces(document)).pinScene).toBe(true);
    expect(activeWorkspace(normalizeWorkspaces(document)).sceneName).toBe('Scene.001');
    applyWorkspacesOperator(document, {
      operator: 'setAddonFilter',
      source: 'rigify, node_wrangler',
    });
    expect(activeWorkspace(normalizeWorkspaces(document)).addonFilter).toEqual([
      'rigify',
      'node_wrangler',
    ]);
    applyWorkspacesOperator(document, { operator: 'deleteWorkspace' });
    expect(normalizeWorkspaces(document).workspaces.length).toBe(16);
  });

  test('area split/join/swap/type/regions and properties tabs', () => {
    const document = defaultSceneDocument();
    const before = activeWorkspace(normalizeWorkspaces(document)).areas.length;
    const split = applyWorkspacesOperator(document, { operator: 'splitArea' });
    let workspace = activeWorkspace(normalizeWorkspaces(document));
    expect(workspace.areas.length).toBe(before + 1);
    expect(split.output[0]).toBe(workspace.activeAreaId);
    applyWorkspacesOperator(document, {
      operator: 'setAreaType',
      areaId: workspace.activeAreaId,
      editorType: 'shader',
    });
    workspace = activeWorkspace(normalizeWorkspaces(document));
    expect(workspace.areas.find((a) => a.id === workspace.activeAreaId)?.type).toBe('shader');
    expect(() =>
      applyWorkspacesOperator(document, { operator: 'setAreaType', editorType: 'nope' }),
    ).toThrow();
    const first = workspace.areas[0] as (typeof workspace.areas)[number];
    const firstX = first.x;
    applyWorkspacesOperator(document, {
      operator: 'swapAreas',
      areaId: first.id,
      otherAreaId: workspace.areas[1]?.id,
    });
    workspace = activeWorkspace(normalizeWorkspaces(document));
    expect(workspace.areas[0]?.x).not.toBe(firstX);
    applyWorkspacesOperator(document, {
      operator: 'toggleRegion',
      areaId: first.id,
      region: 'sidebar',
    });
    workspace = activeWorkspace(normalizeWorkspaces(document));
    expect(workspace.areas[0]?.regions.sidebar.collapsed).toBe(false);
    applyWorkspacesOperator(document, {
      operator: 'flipRegion',
      areaId: first.id,
      region: 'sidebar',
    });
    expect(activeWorkspace(normalizeWorkspaces(document)).areas[0]?.regions.sidebar.side).toBe(
      'left',
    );
    applyWorkspacesOperator(document, { operator: 'joinArea', areaId: first.id });
    expect(activeWorkspace(normalizeWorkspaces(document)).areas.length).toBe(before);
    const dup = applyWorkspacesOperator(document, { operator: 'duplicateArea', panelId: 'p1' });
    expect(dup.output).toEqual(['p1']);
    expect(normalizeWorkspaces(document).panels.some((p) => p.id === 'p1')).toBe(true);

    expect(propertiesTabsFor('camera').filter((t) => t === 'modifiers')).toEqual([]);
    expect(propertiesTabsFor('camera')).toContain('render');
    expect(propertiesTabsFor('mesh')).toContain('material');
    expect(propertiesTabsFor(undefined)).toContain('world');
    applyWorkspacesOperator(document, { operator: 'setPropertiesTab', tab: 'render' });
    expect(activeWorkspace(normalizeWorkspaces(document)).propertiesTab).toBe('render');
  });

  test('preferences, theme presets and JSON/XML codec', () => {
    const document = defaultSceneDocument();
    applyWorkspacesOperator(document, {
      operator: 'updatePreference',
      key: 'system.undoSteps',
      value: 64,
    });
    expect(normalizeWorkspaces(document).preferences.system.undoSteps).toBe(64);
    applyWorkspacesOperator(document, {
      operator: 'updatePreference',
      key: 'developerExtras',
      value: true,
    });
    expect(normalizeWorkspaces(document).preferences.developerExtras).toBe(true);
    expect(() =>
      applyWorkspacesOperator(document, { operator: 'updatePreference', key: 'nope', value: 1 }),
    ).toThrow();

    applyWorkspacesOperator(document, { operator: 'applyThemePreset', name: 'blenderLight' });
    let state = normalizeWorkspaces(document);
    expect(state.theme.colors['ui.background']).toBe('#e8e8e8');
    applyWorkspacesOperator(document, {
      operator: 'setThemeColor',
      key: 'ui.accent',
      value: '#FF8800',
    });
    state = normalizeWorkspaces(document);
    expect(state.theme.colors['ui.accent']).toBe('#ff8800');
    expect(state.theme.name).toBe('custom');
    const json = exportTheme(state, 'json');
    const xml = exportTheme(state, 'xml');
    expect(xml).toContain('<color key="ui.accent" value="#ff8800"/>');
    const other = defaultSceneDocument();
    const otherState = normalizeWorkspaces(other);
    expect(importTheme(otherState, json).ok).toBe(true);
    expect(otherState.theme.colors['ui.accent']).toBe('#ff8800');
    expect(importTheme(otherState, xml).applied).toBeGreaterThan(10);
    expect(importTheme(otherState, 'not a theme').ok).toBe(false);
    const exported = applyWorkspacesOperator(document, { operator: 'exportTheme', format: 'xml' });
    expect(exported.output[0]).toContain('<theme');
  });

  test('studio lights, favourites, pies, search and tooltips', () => {
    const document = defaultSceneDocument();
    const added = applyWorkspacesOperator(document, {
      operator: 'addStudioLight',
      name: 'My HDR',
      source: 'data:image/x-hdr;base64,AAAA',
    });
    let state = normalizeWorkspaces(document);
    expect(state.studioLights.some((l) => l.name === 'My HDR')).toBe(true);
    expect(state.preferences.lights.studioLight).toBe(added.output[0]!);
    applyWorkspacesOperator(document, { operator: 'removeStudioLight', key: added.output[0] });
    expect(normalizeWorkspaces(document).studioLights.some((l) => l.name === 'My HDR')).toBe(false);
    expect(() =>
      applyWorkspacesOperator(document, { operator: 'removeStudioLight', key: 'studio-city' }),
    ).toThrow();

    applyWorkspacesOperator(document, {
      operator: 'toggleFavourite',
      key: 'mesh.bevel',
      mode: 'edit',
    });
    state = normalizeWorkspaces(document);
    expect(state.quickFavourites.edit).toContain('mesh.bevel');
    applyWorkspacesOperator(document, {
      operator: 'toggleFavourite',
      key: 'mesh.bevel',
      mode: 'edit',
    });
    expect(
      (normalizeWorkspaces(document).quickFavourites.edit ?? []).filter((f) => f === 'mesh.bevel'),
    ).toEqual([]);
    applyWorkspacesOperator(document, { operator: 'setFavouritesMode', mode: 'edit' });
    expect(normalizeWorkspaces(document).favouritesMode).toBe('edit');

    const pie = applyWorkspacesOperator(document, {
      operator: 'invokePie',
      pie: 'shading',
      item: 'rendered',
    });
    expect(pie.message).toContain('Rendered');
    expect(pie.output[0]).toContain('RENDERED');
    expect(() =>
      applyWorkspacesOperator(document, { operator: 'invokePie', pie: 'nope' }),
    ).toThrow();

    expect(fuzzyScore('ext', 'Extrude Region')).toBeGreaterThan(0);
    expect(fuzzyScore('zzz', 'Extrude Region')).toBe(-1);
    expect(searchMenus('principled')[0]?.id).toBe('shader.principled');
    expect(searchMenus('save', 'operator')[0]?.id).toBe('wm.save');
    expect(searchMenus('', 'node').every((e) => e.kind === 'node')).toBe(true);

    state = normalizeWorkspaces(document);
    expect(tooltipFor(state, 'mesh.bevel')?.shortcut).toBe('Ctrl+B');
    expect(tooltipFor(state, 'mesh.bevel')?.python).toBe('');
    state.preferences.developerExtras = true;
    expect(tooltipFor(state, 'mesh.bevel')?.python).toContain('bpy.ops.mesh.bevel');
    state.preferences.tooltips = false;
    expect(tooltipFor(state, 'mesh.bevel')).toBeNull();
  });

  test('status, save/autosave, layout undo/redo, persistence and panel sync', () => {
    const document = defaultSceneDocument();
    const readout = workspacesReadout(document, 'extrude');
    expect(readout.workspaceCount).toBe(15);
    expect(readout.status.objects).toBe(document.objects.length);
    expect(readout.search[0]?.id).toBe('mesh.extrude');
    expect(readout.integration.omnibarCommands).toContain('blender.mesh.extrude');
    expect(readout.pies.length).toBe(7);

    applyWorkspacesOperator(document, { operator: 'splitArea' });
    expect(normalizeWorkspaces(document).status.dirty).toBe(true);
    expect(workspacesReadout(document).status.canUndo).toBe(true);
    const areasAfterSplit = activeWorkspace(normalizeWorkspaces(document)).areas.length;
    applyWorkspacesOperator(document, { operator: 'undoLayout' });
    expect(activeWorkspace(normalizeWorkspaces(document)).areas.length).toBe(areasAfterSplit - 1);
    applyWorkspacesOperator(document, { operator: 'redoLayout' });
    expect(activeWorkspace(normalizeWorkspaces(document)).areas.length).toBe(areasAfterSplit);
    const saved = applyWorkspacesOperator(document, { operator: 'markSaved' });
    expect(normalizeWorkspaces(document).status.saveState).toBe('saved');
    applyWorkspacesOperator(document, { operator: 'markDirty' });
    applyWorkspacesOperator(document, { operator: 'autosave' });
    expect(normalizeWorkspaces(document).status.saveState).toBe('autosaved');
    expect(normalizeWorkspaces(document).status.autosaveAt).toBeGreaterThan(0);

    const layout = serializeLayout(normalizeWorkspaces(document));
    expect(saved.output[0]).toContain('workspaces');
    const other = defaultSceneDocument();
    expect(restoreLayout(other, layout).ok).toBe(true);
    expect(activeWorkspace(normalizeWorkspaces(other)).areas.length).toBe(areasAfterSplit);
    expect(restoreLayout(other, '{}').ok).toBe(false);

    applyWorkspacesOperator(document, { operator: 'registerPanel', panelId: 'panel-a' });
    applyWorkspacesOperator(document, { operator: 'activateWorkspace', workspaceId: 'uv-editing' });
    const sync = applyWorkspacesOperator(document, {
      operator: 'panelSync',
      panelId: 'panel-a',
      query: 'bevel',
      key: 'mesh.bevel',
    });
    expect(sync.message).toContain('synced');
    expect(sync.output.some((line) => line.includes('mesh.bevel'))).toBe(true);
    const again = applyWorkspacesOperator(document, { operator: 'panelSync', panelId: 'panel-a' });
    expect(again.message).toContain('in sync');

    applyWorkspacesOperator(document, { operator: 'resetWorkspaces' });
    expect(normalizeWorkspaces(document).workspaces.length).toBe(15);
    expect(activeWorkspace(normalizeWorkspaces(document)).name).toBe('Layout');
  });
});
