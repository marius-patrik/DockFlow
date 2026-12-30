/** Part 3 of 3 — split from ../workspaces.ts; entry re-exports all parts. */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type {
  BlenderSceneDocument,
  BlenderWorkspacePreferences,
  BlenderWorkspaces,
} from '../scene-types';
import { PIE_MENUS, SEARCH_CATALOGUE } from './part-01';
import {
  activeWorkspace,
  BLENDER_DEFAULT_FONT_SIZE_PX,
  normalizeWorkspaces,
  propertiesTabsFor,
  searchMenus,
  str,
} from './part-02';

export function serializeLayout(state: BlenderWorkspaces): string {
  return JSON.stringify({
    layoutVersion: state.layoutVersion,
    activeWorkspaceId: state.activeWorkspaceId,
    workspaces: state.workspaces,
    preferences: state.preferences,
    theme: state.theme,
    quickFavourites: state.quickFavourites,
    favouritesMode: state.favouritesMode,
  });
}

export function restoreLayout(
  document: BlenderSceneDocument,
  source: string,
): { ok: boolean; errors: string[] } {
  try {
    const parsed = JSON.parse(source) as Partial<BlenderWorkspaces>;
    if (!Array.isArray(parsed.workspaces) || !parsed.workspaces.length) {
      return { ok: false, errors: ['layout has no workspaces'] };
    }
    const current = normalizeWorkspaces(document);
    document.workspaces = {
      ...current,
      workspaces: parsed.workspaces,
      activeWorkspaceId: str(parsed.activeWorkspaceId),
      preferences: parsed.preferences ?? current.preferences,
      theme: parsed.theme ?? current.theme,
      quickFavourites: parsed.quickFavourites ?? current.quickFavourites,
      favouritesMode:
        typeof parsed.favouritesMode === 'string' && parsed.favouritesMode
          ? parsed.favouritesMode
          : current.favouritesMode,
      revision: current.revision + 1,
    } as BlenderWorkspaces;
    normalizeWorkspaces(document);
    return { ok: true, errors: [] };
  } catch (error) {
    ignoreCaughtError(
      'parse blender layout',
      error,
      'invalid JSON is reported to the user in the errors list',
    );
    return { ok: false, errors: ['layout is not valid JSON'] };
  }
}

/** Snapshot the workspace list for layout undo (capped by preference). */
export function pushLayoutHistory(state: BlenderWorkspaces): void {
  state.history.undo.push(
    JSON.stringify({ workspaces: state.workspaces, activeWorkspaceId: state.activeWorkspaceId }),
  );
  const cap = state.preferences.system.undoSteps;
  if (state.history.undo.length > cap) {
    state.history.undo = state.history.undo.slice(-cap);
  }
  state.history.redo = [];
}

export function statusBar(document: BlenderSceneDocument, state: BlenderWorkspaces) {
  let vertices = 0;
  let faces = 0;
  let triangles = 0;
  for (const object of document.objects) {
    if (object.mesh) {
      vertices += object.mesh.vertices.length;
      faces += object.mesh.faces.length;
      triangles += object.mesh.faces.reduce((sum, face) => sum + Math.max(0, face.length - 2), 0);
    }
  }
  return {
    objects: document.objects.length,
    vertices,
    faces,
    triangles,
    activeTool: state.status.activeTool,
    toolHint: `${state.status.activeTool} tool — Q favourites, Z shading, F3 search`,
    jobLabel: state.status.jobLabel,
    jobProgress: state.status.jobProgress,
    memoryBytes: JSON.stringify(document).length,
    version: 'Dockflow 3D (Blender parity)',
    dirty: state.status.dirty,
    saveState: state.status.saveState,
    autosaveAt: state.status.autosaveAt,
    canUndo: state.history.undo.length > 0,
    canRedo: state.history.redo.length > 0,
    revision: state.revision,
    panelCount: state.panels.length,
  };
}

/** Dockflow shell contract contributions of the active workspace. */
export function integrationContract(state: BlenderWorkspaces) {
  const workspace = activeWorkspace(state);
  return {
    panel: 'blender',
    titlebarToolbar: ['workspace.switch', 'area.split', 'layout.undo', 'layout.redo', 'file.save'],
    contextMenuTargets: workspace.areas.map((area) => `blender-area:${area.type}`),
    omnibarCommands: SEARCH_CATALOGUE.filter((e) => e.kind === 'operator').map(
      (e) => `blender.${e.id}`,
    ),
    sidebarSections: [
      'workspaces',
      'scripting',
      'tracking',
      'sequencer',
      'rendering',
      'greasePencil',
      'animation',
      'properties',
    ],
    activeWorkspace: workspace.name,
    editorTypesInUse: [...new Set(workspace.areas.map((area) => area.type))],
  };
}

export function workspacesReadout(document: BlenderSceneDocument, query = '', activeObjectId = '') {
  const state = normalizeWorkspaces(document);
  const workspace = activeWorkspace(state);
  const activeObject =
    document.objects.find((object) => object.id === activeObjectId) ?? document.objects[0];
  return {
    workspaceCount: state.workspaces.length,
    builtinCount: state.workspaces.filter((w) => w.builtin).length,
    activeWorkspace: workspace.name,
    activeWorkspaceId: workspace.id,
    areaCount: workspace.areas.length,
    editorTypes: workspace.areas.map((area) => area.type),
    propertiesTabs: propertiesTabsFor(activeObject?.kind),
    activePropertiesTab: workspace.propertiesTab,
    themeName: state.theme.name,
    themeColorCount: Object.keys(state.theme.colors).length,
    studioLightCount: state.studioLights.length,
    favourites: state.quickFavourites[state.favouritesMode] ?? [],
    favouritesMode: state.favouritesMode,
    search: searchMenus(query),
    pies: Object.entries(PIE_MENUS).map(([id, pie]) => ({
      id,
      label: pie.label,
      shortcut: pie.shortcut,
      itemCount: pie.items.length,
    })),
    status: statusBar(document, state),
    integration: integrationContract(state),
    revision: state.revision,
  };
}

/**
 * Viewport pixel-ratio multiplier from preferences (stock 1 = the
 * old fixed min(devicePixelRatio, 2) cap, scaled by this factor).
 */
export function blenderResolutionScale(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.resolutionScale;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(4, Math.max(0.25, value))
    : 1;
}

/** Transform gizmo visibility from preferences (stock shown). */
export function blenderShowGizmos(prefs: BlenderWorkspacePreferences): boolean {
  return prefs.viewport?.showGizmos !== false;
}

/* settings-dead-b2: viewport/input/navigation/colour prefs wired. */

/** Pixel-ratio cap from viewport quality (stock high = 2) × resolutionScale. */
export function blenderPixelRatio(prefs: BlenderWorkspacePreferences, dpr: number): number {
  const cap =
    prefs.viewport?.quality === 'low' ? 1 : prefs.viewport?.quality === 'medium' ? 1.5 : 2;
  return Math.min(dpr || 1, cap) * blenderResolutionScale(prefs);
}

/** Overlay line/point size scale (stock lineWidth 1). */
export function blenderLineWidth(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.lineWidth;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(4, Math.max(0.5, value))
    : 1;
}

/** Viewport host font size px (stock 11). */
export function blenderFontSize(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.fontSize;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(24, Math.max(8, value))
    : BLENDER_DEFAULT_FONT_SIZE_PX;
}

/** Sculpt/lasso sample spacing scale from drag threshold (stock 3px). */
export function blenderDragThresholdScale(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.input?.dragThreshold;
  return typeof value === 'number' && value > 0 ? Math.min(10, Math.max(0.25, value / 3)) : 1;
}

/** Sculpt dab pressure: tablet pressure off forces full pressure. */
export function blenderDabPressure(
  prefs: BlenderWorkspacePreferences,
  eventPressure: number,
): number {
  if (prefs.input?.tabletPressure === false) return 1;
  return eventPressure > 0 ? eventPressure : 1;
}

export function blenderZoomToMouse(prefs: BlenderWorkspacePreferences): boolean {
  return prefs.navigation?.zoomToMouse !== false;
}

/** Orbit style: trackball frees panning + faster rotate; turntable stock. */
export function blenderOrbitStyle(prefs: BlenderWorkspacePreferences): {
  screenSpacePanning: boolean;
  rotateSpeed: number;
} {
  return prefs.navigation?.orbitStyle === 'trackball'
    ? { screenSpacePanning: true, rotateSpeed: 1.4 }
    : { screenSpacePanning: false, rotateSpeed: 1 };
}

/** Tone exposure from colour management (stock exposure 0, gamma 1 = 1). */
export function blenderToneExposure(prefs: BlenderWorkspacePreferences): number {
  const exposure = prefs.colourManagement?.exposure ?? 0;
  const gamma = prefs.colourManagement?.gamma ?? 1;
  const value = 2 ** exposure * (gamma > 0 ? gamma : 1);
  return Number.isFinite(value) ? Math.min(8, Math.max(0.125, value)) : 1;
}

/** Hemisphere intensity per studio light (stock studio-city = 1.2). */
export function blenderStudioLightIntensity(prefs: BlenderWorkspacePreferences): number {
  switch (prefs.lights?.studioLight) {
    case 'studio-forest':
      return 1.0;
    case 'studio-sunset':
      return 1.45;
    default:
      return 1.2;
  }
}
