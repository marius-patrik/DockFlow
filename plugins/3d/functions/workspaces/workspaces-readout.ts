import type { BlenderSceneDocument } from '../scene-types';
import { activeWorkspace } from './active-workspace';
import { integrationContract } from './integration-contract';
import { normalizeWorkspaces } from './normalize-workspaces';
import { propertiesTabsFor } from './properties-tabs-for';
import { searchMenus } from './search-menus';
import { statusBar } from './status-bar';
import { PIE_MENUS } from './workspaces-catalogue';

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
