import type { BlenderWorkspaces } from '../scene-types';
import { builtinWorkspaces } from './builtin-workspaces';
import { defaultPreferences } from './default-preferences';
import { THEME_PRESETS } from './workspaces-catalogue';

export function defaultWorkspaces(): BlenderWorkspaces {
  return {
    workspaces: builtinWorkspaces(),
    activeWorkspaceId: 'layout',
    preferences: defaultPreferences(),
    theme: { name: 'blenderDark', colors: { ...THEME_PRESETS.blenderDark } },
    studioLights: [
      { id: 'studio-city', name: 'City', kind: 'studio', builtin: true, dataUrl: '' },
      { id: 'studio-forest', name: 'Forest', kind: 'studio', builtin: true, dataUrl: '' },
      { id: 'studio-sunset', name: 'Sunset', kind: 'studio', builtin: true, dataUrl: '' },
      { id: 'matcap-clay', name: 'Clay', kind: 'matcap', builtin: true, dataUrl: '' },
      { id: 'matcap-metal', name: 'Metal', kind: 'matcap', builtin: true, dataUrl: '' },
      { id: 'matcap-pearl', name: 'Pearl', kind: 'matcap', builtin: true, dataUrl: '' },
    ],
    quickFavourites: { object: ['object.duplicate', 'transform.translate'] },
    favouritesMode: 'object',
    status: {
      dirty: false,
      saveState: 'saved',
      autosaveAt: 0,
      activeTool: 'select',
      jobLabel: '',
      jobProgress: 0,
    },
    history: { undo: [], redo: [] },
    panels: [],
    revision: 1,
    layoutVersion: 1,
    lastSavedAt: 0,
  };
}
