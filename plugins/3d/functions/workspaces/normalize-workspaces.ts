import type {
  BlenderEditorType,
  BlenderSceneDocument,
  BlenderWorkspace,
  BlenderWorkspaces,
} from '../scene-types';
import { HEX } from './builtin-layouts';
import { clamp } from './clamp';
import { defaultWorkspaces } from './default-workspaces';
import { makeArea } from './make-area';
import { normalizeArea } from './normalize-area';
import { normalizePreferences } from './normalize-preferences';
import { num } from './num';
import { str } from './str';
import { THEME_PRESETS, WORKSPACES_CATALOGUE } from './workspaces-catalogue';

export function normalizeWorkspaces(document: BlenderSceneDocument): BlenderWorkspaces {
  const raw = (document.workspaces ?? {}) as Partial<BlenderWorkspaces>;
  const base = defaultWorkspaces();
  const seen = new Set<string>();
  const workspaces = (
    Array.isArray(raw.workspaces) && raw.workspaces.length ? raw.workspaces : base.workspaces
  )
    .slice(0, 64)
    .map((entry, i) => {
      let id = str(entry?.id) || `workspace-${i + 1}`;
      while (seen.has(id)) id = `${id}-2`;
      seen.add(id);
      const areas = (
        Array.isArray(entry?.areas) && entry.areas.length
          ? entry.areas
          : [makeArea('viewport3d', 0, 0, 1, 1)]
      )
        .slice(0, 32)
        .map(normalizeArea);
      return {
        id,
        name: str(entry?.name).slice(0, 80) || `Workspace ${i + 1}`,
        builtin: entry?.builtin === true,
        icon: str(entry?.icon).slice(0, 40) || id,
        areas,
        activeAreaId: areas.some((a) => a.id === entry?.activeAreaId)
          ? (entry?.activeAreaId as string)
          : (areas[0]?.id ?? ''),
        pinScene: entry?.pinScene === true,
        sceneName: str(entry?.sceneName).slice(0, 120),
        addonFilter: (Array.isArray(entry?.addonFilter) ? entry.addonFilter : [])
          .filter((v): v is string => typeof v === 'string')
          .slice(0, 128),
        propertiesTab: (WORKSPACES_CATALOGUE.propertiesTabs as readonly string[]).includes(
          entry?.propertiesTab ?? '',
        )
          ? (entry?.propertiesTab as string)
          : 'object',
      } satisfies BlenderWorkspace;
    });
  const colors: Record<string, string> = { ...THEME_PRESETS.blenderDark };
  if (raw.theme?.colors && typeof raw.theme.colors === 'object') {
    for (const [key, value] of Object.entries(raw.theme.colors).slice(0, 128)) {
      if (typeof value === 'string' && HEX.test(value))
        colors[key.slice(0, 60)] = value.toLowerCase();
    }
  }
  const favourites: Record<string, string[]> = {};
  if (raw.quickFavourites && typeof raw.quickFavourites === 'object') {
    for (const [mode, list] of Object.entries(raw.quickFavourites).slice(0, 16)) {
      favourites[mode.slice(0, 40)] = (Array.isArray(list) ? list : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(0, 64);
    }
  }
  const state: BlenderWorkspaces = {
    workspaces,
    activeWorkspaceId: workspaces.some((w) => w.id === raw.activeWorkspaceId)
      ? (raw.activeWorkspaceId as string)
      : (workspaces[0]?.id ?? 'layout'),
    preferences: normalizePreferences(raw.preferences),
    theme: { name: str(raw.theme?.name).slice(0, 60) || 'blenderDark', colors },
    studioLights: (Array.isArray(raw.studioLights) && raw.studioLights.length
      ? raw.studioLights
      : base.studioLights
    )
      .slice(0, 128)
      .map((entry, i) => ({
        id: str(entry?.id) || `light-${i + 1}`,
        name: str(entry?.name).slice(0, 80) || `Light ${i + 1}`,
        kind: entry?.kind === 'matcap' ? ('matcap' as const) : ('studio' as const),
        builtin: entry?.builtin === true,
        dataUrl: str(entry?.dataUrl).slice(0, 2_000_000),
      })),
    quickFavourites: Object.keys(favourites).length ? favourites : base.quickFavourites,
    favouritesMode: str(raw.favouritesMode).slice(0, 40) || 'object',
    status: {
      dirty: raw.status?.dirty === true,
      saveState: (['saved', 'unsaved', 'autosaved'].includes(raw.status?.saveState ?? '')
        ? raw.status?.saveState
        : 'saved') as BlenderWorkspaces['status']['saveState'],
      autosaveAt: num(raw.status?.autosaveAt, 0),
      activeTool: str(raw.status?.activeTool).slice(0, 60) || 'select',
      jobLabel: str(raw.status?.jobLabel).slice(0, 120),
      jobProgress: clamp(num(raw.status?.jobProgress, 0), 0, 1),
    },
    history: {
      undo: (Array.isArray(raw.history?.undo) ? raw.history.undo : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(-256),
      redo: (Array.isArray(raw.history?.redo) ? raw.history.redo : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(-256),
    },
    panels: (Array.isArray(raw.panels) ? raw.panels : []).slice(0, 64).map((entry, i) => ({
      id: str(entry?.id) || `panel-${i + 1}`,
      editorType: (WORKSPACES_CATALOGUE.editorTypes as readonly string[]).includes(
        entry?.editorType ?? '',
      )
        ? (entry?.editorType as BlenderEditorType)
        : 'viewport3d',
      revision: Math.max(0, Math.round(num(entry?.revision, 0))),
      lastSeenAt: num(entry?.lastSeenAt, 0),
    })),
    revision: Math.max(1, Math.round(num(raw.revision, 1))),
    layoutVersion: Math.max(1, Math.round(num(raw.layoutVersion, 1))),
    lastSavedAt: num(raw.lastSavedAt, 0),
  };
  document.workspaces = state;
  return state;
}
