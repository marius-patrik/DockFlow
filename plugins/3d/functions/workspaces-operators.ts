import type { BlenderEditorType, BlenderSceneDocument, BlenderWorkspace } from './scene-types';
import {
  activeWorkspace,
  applyThemePreset,
  exportTheme,
  importTheme,
  makeArea,
  normalizeWorkspaces,
  PIE_MENUS,
  pushLayoutHistory,
  restoreLayout,
  searchMenus,
  serializeLayout,
  tooltipFor,
  WORKSPACES_CATALOGUE,
  workspacesId,
} from './workspaces';

/** Workspace operators (slice 37, §19): every panel/MCP edit routes
 * through here so the server stays authoritative. Layout-affecting
 * operators snapshot history first (undo/redo + dirty indicator). */
export interface WorkspacesOperatorInput {
  operator: (typeof WORKSPACES_CATALOGUE.operators)[number];
  workspaceId?: string | undefined;
  areaId?: string | undefined;
  otherAreaId?: string | undefined;
  name?: string | undefined;
  editorType?: string | undefined;
  region?: string | undefined;
  direction?: string | undefined;
  tab?: string | undefined;
  key?: string | undefined;
  value?: string | number | boolean | undefined;
  source?: string | undefined;
  format?: string | undefined;
  mode?: string | undefined;
  pie?: string | undefined;
  item?: string | undefined;
  panelId?: string | undefined;
  query?: string | undefined;
  index?: number | undefined;
}

export interface WorkspacesOperatorResult {
  message: string;
  output: string[];
}

const LAYOUT_OPS = new Set([
  'addWorkspace',
  'duplicateWorkspace',
  'deleteWorkspace',
  'renameWorkspace',
  'reorderWorkspace',
  'splitArea',
  'joinArea',
  'swapAreas',
  'setAreaType',
  'toggleRegion',
  'flipRegion',
  'resetWorkspaces',
]);

export function applyWorkspacesOperator(
  document: BlenderSceneDocument,
  input: WorkspacesOperatorInput,
): WorkspacesOperatorResult {
  const state = normalizeWorkspaces(document);
  const workspace = (): BlenderWorkspace => {
    const found =
      state.workspaces.find((entry) => entry.id === input.workspaceId) ?? activeWorkspace(state);
    return found;
  };
  const area = (ws: BlenderWorkspace) => {
    const found =
      ws.areas.find((entry) => entry.id === input.areaId) ??
      ws.areas.find((entry) => entry.id === ws.activeAreaId) ??
      ws.areas[0];
    if (!found) throw new Error('editor area not found');
    return found;
  };
  if (LAYOUT_OPS.has(input.operator)) pushLayoutHistory(state);
  if (input.operator !== 'panelSync') state.revision += 1;
  if (input.operator !== 'markSaved' && input.operator !== 'autosave') {
    state.status.dirty = true;
    state.status.saveState = 'unsaved';
  }

  switch (input.operator) {
    case 'activateWorkspace': {
      const target = workspace();
      state.activeWorkspaceId = target.id;
      return { message: `workspace ${target.name}`, output: [] };
    }
    case 'addWorkspace': {
      const created: BlenderWorkspace = {
        id: workspacesId('workspace'),
        name: input.name?.trim().slice(0, 80) || `Workspace ${state.workspaces.length + 1}`,
        builtin: false,
        icon: 'custom',
        areas: [makeArea('viewport3d', 0, 0, 0.78, 1), makeArea('properties', 0.78, 0, 0.22, 1)],
        activeAreaId: '',
        pinScene: false,
        sceneName: '',
        addonFilter: [],
        propertiesTab: 'object',
      };
      created.activeAreaId = created.areas[0]?.id ?? '';
      state.workspaces.push(created);
      state.activeWorkspaceId = created.id;
      return { message: `added workspace ${created.name}`, output: [] };
    }
    case 'duplicateWorkspace': {
      const source = workspace();
      const copy = structuredClone(source);
      copy.id = workspacesId('workspace');
      copy.name = `${source.name} Copy`.slice(0, 80);
      copy.builtin = false;
      copy.areas = copy.areas.map((entry) => ({ ...entry, id: workspacesId('area') }));
      copy.activeAreaId = copy.areas[0]?.id ?? '';
      state.workspaces.splice(state.workspaces.indexOf(source) + 1, 0, copy);
      state.activeWorkspaceId = copy.id;
      return { message: `duplicated workspace ${source.name}`, output: [] };
    }
    case 'deleteWorkspace': {
      const target = workspace();
      if (state.workspaces.length <= 1) throw new Error('cannot delete the last workspace');
      state.workspaces = state.workspaces.filter((entry) => entry.id !== target.id);
      if (state.activeWorkspaceId === target.id) {
        state.activeWorkspaceId = state.workspaces[0]?.id ?? '';
      }
      return { message: `deleted workspace ${target.name}`, output: [] };
    }
    case 'renameWorkspace': {
      const target = workspace();
      if (!input.name?.trim()) throw new Error('workspace name required');
      target.name = input.name.trim().slice(0, 80);
      return { message: `renamed workspace to ${target.name}`, output: [] };
    }
    case 'reorderWorkspace': {
      const target = workspace();
      const from = state.workspaces.indexOf(target);
      const to = Math.min(
        state.workspaces.length - 1,
        Math.max(0, Math.round(input.index ?? from)),
      );
      state.workspaces.splice(from, 1);
      state.workspaces.splice(to, 0, target);
      return { message: `moved ${target.name} to position ${to + 1}`, output: [] };
    }
    case 'pinScene': {
      const target = workspace();
      target.pinScene = !target.pinScene;
      target.sceneName = target.pinScene ? (input.name?.trim().slice(0, 120) ?? '') : '';
      return {
        message: `${target.name} pin scene=${target.pinScene}${target.sceneName ? ` (${target.sceneName})` : ''}`,
        output: [],
      };
    }
    case 'setAddonFilter': {
      const target = workspace();
      target.addonFilter = (input.source ?? '')
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)
        .slice(0, 128);
      return {
        message: `${target.name} add-on filter: ${target.addonFilter.length || 'all'}`,
        output: target.addonFilter,
      };
    }
    case 'splitArea': {
      const ws = workspace();
      const target = area(ws);
      const vertical = input.direction !== 'horizontal';
      const created = vertical
        ? makeArea(
            target.type,
            target.x + target.width / 2,
            target.y,
            target.width / 2,
            target.height,
          )
        : makeArea(
            target.type,
            target.x,
            target.y + target.height / 2,
            target.width,
            target.height / 2,
          );
      if (vertical) target.width /= 2;
      else target.height /= 2;
      ws.areas.push(created);
      ws.activeAreaId = created.id;
      return {
        message: `split ${target.type} area (${vertical ? 'vertical' : 'horizontal'})`,
        output: [created.id],
      };
    }
    case 'joinArea': {
      const ws = workspace();
      const target = area(ws);
      const other =
        ws.areas.find((entry) => entry.id === input.otherAreaId) ??
        ws.areas.find((entry) => entry.id !== target.id);
      if (!other) throw new Error('no second area to join');
      target.x = Math.min(target.x, other.x);
      target.y = Math.min(target.y, other.y);
      target.width = Math.min(
        1,
        Math.max(target.x + target.width, other.x + other.width) - target.x,
      );
      target.height = Math.min(
        1,
        Math.max(target.y + target.height, other.y + other.height) - target.y,
      );
      ws.areas = ws.areas.filter((entry) => entry.id !== other.id);
      ws.activeAreaId = target.id;
      return { message: `joined areas into ${target.type}`, output: [] };
    }
    case 'swapAreas': {
      const ws = workspace();
      const target = area(ws);
      const other =
        ws.areas.find((entry) => entry.id === input.otherAreaId) ??
        ws.areas.find((entry) => entry.id !== target.id);
      if (!other) throw new Error('no second area to swap');
      const rect = { x: target.x, y: target.y, width: target.width, height: target.height };
      target.x = other.x;
      target.y = other.y;
      target.width = other.width;
      target.height = other.height;
      other.x = rect.x;
      other.y = rect.y;
      other.width = rect.width;
      other.height = rect.height;
      return { message: `swapped ${target.type} with ${other.type}`, output: [] };
    }
    case 'duplicateArea': {
      const ws = workspace();
      const target = area(ws);
      const panel = {
        id: input.panelId?.trim().slice(0, 100) || workspacesId('panel'),
        editorType: target.type,
        revision: state.revision,
        lastSeenAt: Date.now(),
      };
      state.panels = [...state.panels.filter((entry) => entry.id !== panel.id), panel].slice(-64);
      return {
        message: `duplicated ${target.type} area into Dockflow panel ${panel.id}`,
        output: [panel.id],
      };
    }
    case 'setAreaType': {
      const ws = workspace();
      const target = area(ws);
      if (
        !(WORKSPACES_CATALOGUE.editorTypes as readonly string[]).includes(input.editorType ?? '')
      ) {
        throw new Error(`unknown editor type ${input.editorType ?? ''}`);
      }
      target.type = input.editorType as BlenderEditorType;
      ws.activeAreaId = target.id;
      return { message: `area type ${target.type}`, output: [] };
    }
    case 'setActiveArea': {
      const ws = workspace();
      const target = area(ws);
      ws.activeAreaId = target.id;
      return { message: `active area ${target.type}`, output: [] };
    }
    case 'toggleRegion':
    case 'flipRegion': {
      const ws = workspace();
      const target = area(ws);
      const regionName = (WORKSPACES_CATALOGUE.regions as readonly string[]).includes(
        input.region ?? '',
      )
        ? (input.region as (typeof WORKSPACES_CATALOGUE.regions)[number])
        : 'sidebar';
      const region = target.regions[regionName];
      if (input.operator === 'toggleRegion') {
        region.collapsed = !region.collapsed;
        return { message: `${regionName} collapsed=${region.collapsed}`, output: [] };
      }
      region.side =
        region.side === 'left'
          ? 'right'
          : region.side === 'right'
            ? 'left'
            : region.side === 'top'
              ? 'bottom'
              : 'top';
      return { message: `${regionName} side=${region.side}`, output: [] };
    }
    case 'setPropertiesTab': {
      const ws = workspace();
      if (!(WORKSPACES_CATALOGUE.propertiesTabs as readonly string[]).includes(input.tab ?? '')) {
        throw new Error(`unknown properties tab ${input.tab ?? ''}`);
      }
      ws.propertiesTab = input.tab as string;
      return { message: `properties tab ${ws.propertiesTab}`, output: [] };
    }
    case 'updatePreference': {
      const key = (input.key ?? '').trim();
      if (!key) throw new Error('preference key required');
      const parts = key.split('.').slice(0, 3);
      let node: Record<string, unknown> = state.preferences as unknown as Record<string, unknown>;
      for (const part of parts.slice(0, -1)) {
        const next = node[part];
        if (!next || typeof next !== 'object') throw new Error(`unknown preference ${key}`);
        node = next as Record<string, unknown>;
      }
      const leaf = parts[parts.length - 1] as string;
      if (!(leaf in node)) throw new Error(`unknown preference ${key}`);
      node[leaf] = input.value;
      normalizeWorkspaces(document);
      return { message: `preference ${key} = ${String(input.value)}`, output: [] };
    }
    case 'applyThemePreset': {
      if (!applyThemePreset(state, input.name ?? '')) {
        throw new Error(`unknown theme preset ${input.name ?? ''}`);
      }
      return { message: `theme ${state.theme.name}`, output: [] };
    }
    case 'setThemeColor': {
      const key = (input.key ?? '').trim().slice(0, 60);
      const value = typeof input.value === 'string' ? input.value : '';
      if (!key || !/^#[0-9a-fA-F]{6}$/.test(value)) throw new Error('theme colour must be #rrggbb');
      state.theme.colors[key] = value.toLowerCase();
      state.theme.name = 'custom';
      return { message: `theme ${key} = ${value.toLowerCase()}`, output: [] };
    }
    case 'exportTheme': {
      const format = input.format === 'xml' ? 'xml' : 'json';
      return { message: `exported theme (${format})`, output: [exportTheme(state, format)] };
    }
    case 'importTheme': {
      const result = importTheme(state, input.source ?? '');
      if (!result.applied) throw new Error(result.errors.join('; ') || 'theme import failed');
      return {
        message: `imported theme ${state.theme.name} (${result.applied} colours)`,
        output: result.errors,
      };
    }
    case 'addStudioLight': {
      const created = {
        id: workspacesId('light'),
        name: input.name?.trim().slice(0, 80) || 'Custom HDR',
        kind: input.mode === 'matcap' ? ('matcap' as const) : ('studio' as const),
        builtin: false,
        dataUrl: (input.source ?? '').slice(0, 2_000_000),
      };
      state.studioLights.push(created);
      if (created.kind === 'studio') state.preferences.lights.studioLight = created.id;
      else state.preferences.lights.matcap = created.id;
      return { message: `added ${created.kind} light ${created.name}`, output: [created.id] };
    }
    case 'removeStudioLight': {
      const target = state.studioLights.find((entry) => entry.id === input.key);
      if (!target) throw new Error('studio light not found');
      if (target.builtin) throw new Error('built-in lights cannot be removed');
      state.studioLights = state.studioLights.filter((entry) => entry.id !== target.id);
      return { message: `removed light ${target.name}`, output: [] };
    }
    case 'toggleFavourite': {
      const mode = input.mode?.trim().slice(0, 40) || state.favouritesMode;
      const id = (input.key ?? '').trim().slice(0, 100);
      if (!id) throw new Error('favourite id required');
      const list = state.quickFavourites[mode] ?? [];
      const exists = list.includes(id);
      state.quickFavourites[mode] = exists ? list.filter((entry) => entry !== id) : [...list, id];
      return {
        message: `${exists ? 'removed' : 'added'} favourite ${id} (${mode})`,
        output: state.quickFavourites[mode] ?? [],
      };
    }
    case 'setFavouritesMode': {
      state.favouritesMode = input.mode?.trim().slice(0, 40) || 'object';
      return { message: `favourites mode ${state.favouritesMode}`, output: [] };
    }
    case 'invokePie': {
      const pie = PIE_MENUS[input.pie ?? ''];
      if (!pie) throw new Error(`unknown pie menu ${input.pie ?? ''}`);
      const item = pie.items.find((entry) => entry.id === input.item) ?? pie.items[0];
      if (!item) throw new Error('pie menu has no items');
      if (input.pie === 'transform') state.status.activeTool = item.id;
      return {
        message: `${pie.label} (${pie.shortcut}): ${item.label}`,
        output: [item.python],
      };
    }
    case 'markSaved': {
      state.status.dirty = false;
      state.status.saveState = 'saved';
      state.lastSavedAt = Date.now();
      return { message: 'saved', output: [serializeLayout(state)] };
    }
    case 'markDirty': {
      state.status.dirty = true;
      state.status.saveState = 'unsaved';
      if (input.name) state.status.activeTool = input.name.slice(0, 60);
      return { message: 'unsaved changes', output: [] };
    }
    case 'autosave': {
      state.status.autosaveAt = Date.now();
      state.status.saveState = 'autosaved';
      state.status.dirty = false;
      return { message: 'autosaved', output: [serializeLayout(state)] };
    }
    case 'undoLayout':
    case 'redoLayout': {
      const undoing = input.operator === 'undoLayout';
      const stack = undoing ? state.history.undo : state.history.redo;
      const snapshot = stack.pop();
      if (!snapshot) throw new Error(undoing ? 'nothing to undo' : 'nothing to redo');
      const current = JSON.stringify({
        workspaces: state.workspaces,
        activeWorkspaceId: state.activeWorkspaceId,
      });
      (undoing ? state.history.redo : state.history.undo).push(current);
      const parsed = JSON.parse(snapshot) as {
        workspaces: BlenderWorkspace[];
        activeWorkspaceId: string;
      };
      state.workspaces = parsed.workspaces;
      state.activeWorkspaceId = parsed.activeWorkspaceId;
      normalizeWorkspaces(document);
      return { message: undoing ? 'layout undo' : 'layout redo', output: [] };
    }
    case 'registerPanel': {
      const panel = {
        id: input.panelId?.trim().slice(0, 100) || workspacesId('panel'),
        editorType: (WORKSPACES_CATALOGUE.editorTypes as readonly string[]).includes(
          input.editorType ?? '',
        )
          ? (input.editorType as BlenderEditorType)
          : 'viewport3d',
        revision: state.revision,
        lastSeenAt: Date.now(),
      };
      state.panels = [...state.panels.filter((entry) => entry.id !== panel.id), panel].slice(-64);
      return {
        message: `panel ${panel.id} registered at revision ${state.revision}`,
        output: [panel.id],
      };
    }
    case 'panelSync': {
      const panel = state.panels.find((entry) => entry.id === input.panelId);
      const stale = panel ? panel.revision < state.revision : true;
      if (panel) {
        panel.revision = state.revision;
        panel.lastSeenAt = Date.now();
      }
      const search = input.query ? searchMenus(input.query).map((e) => `${e.kind}:${e.id}`) : [];
      const tip = input.key ? tooltipFor(state, input.key) : null;
      return {
        message: `revision ${state.revision}${stale ? ' (panel was stale, now synced)' : ' (in sync)'}`,
        output: [
          ...search,
          ...(tip ? [`${tip.label} — ${tip.description} [${tip.shortcut}] ${tip.python}`] : []),
        ],
      };
    }
    case 'restoreLayout': {
      const result = restoreLayout(document, input.source ?? '');
      if (!result.ok) throw new Error(result.errors.join('; '));
      return { message: 'layout restored', output: [] };
    }
    case 'resetWorkspaces': {
      document.workspaces = undefined;
      const fresh = normalizeWorkspaces(document);
      fresh.history = state.history;
      return { message: `reset to ${fresh.workspaces.length} built-in workspaces`, output: [] };
    }
    default:
      throw new Error(`unknown workspaces operator ${input.operator}`);
  }
}
