import type { BlenderWorkspaces } from '../scene-types';
import { SEARCH_CATALOGUE } from './workspaces-catalogue';

export function tooltipFor(
  state: BlenderWorkspaces,
  id: string,
): { label: string; description: string; shortcut: string; python: string } | null {
  if (!state.preferences.tooltips) return null;
  const entry = SEARCH_CATALOGUE.find((candidate) => candidate.id === id);
  if (!entry) return null;
  return {
    label: entry.label,
    description: entry.description,
    shortcut: entry.shortcut,
    python:
      state.preferences.pythonTooltips || state.preferences.developerExtras ? entry.python : '',
  };
}
