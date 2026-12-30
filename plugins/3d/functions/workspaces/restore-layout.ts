import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { BlenderSceneDocument, BlenderWorkspaces } from '../scene-types';
import { normalizeWorkspaces } from './normalize-workspaces';
import { str } from './str';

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
