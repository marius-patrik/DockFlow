import type { PluginKind, PluginManifest } from '@dockflow/lib/image/image-automation';

/** Image slice 22 (§37): scripting / plugin API surface as data — the
 * object-model catalogue scripts program against, the plugin permission
 * model, and pure plugin lifecycle ops. The server engine
 * (packages/server/src/image-scripting.ts) implements exactly this surface in the
 * node:vm sandbox; verification probes exercise every area. */

export const SCRIPT_API_VERSION = '1.0.0';

export const PLUGIN_PERMISSIONS = [
  'document.read',
  'document.write',
  'selection.write',
  'export',
  'panel',
  'automation',
] as const;
export type PluginPermission = (typeof PLUGIN_PERMISSIONS)[number];

/** Permissions a plugin kind must declare to run at all. */
export function requiredPermissions(kind: PluginKind): PluginPermission[] {
  switch (kind) {
    case 'filter':
    case 'automation':
      return ['document.read', 'document.write'];
    case 'file-format':
      return ['document.read', 'export'];
    case 'panel':
      return ['panel'];
  }
}

export function missingPermissions(plugin: PluginManifest): PluginPermission[] {
  const granted = new Set(plugin.permissions ?? []);
  return requiredPermissions(plugin.kind).filter((p) => !granted.has(p));
}

/** Numeric semver-ish compare: negative when a < b. Junk segments are 0. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) =>
    v
      .split('.')
      .slice(0, 4)
      .map((s) => {
        const n = Number.parseInt(s, 10);
        return Number.isFinite(n) && n > 0 ? n : 0;
      });
  const pa = parts(a);
  const pb = parts(b);
  for (let i = 0; i < 4; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export type PluginLifecycleOp =
  | { op: 'install'; plugin: PluginManifest }
  | { op: 'update'; plugin: PluginManifest }
  | { op: 'remove'; pluginId: string }
  | { op: 'enable'; pluginId: string }
  | { op: 'disable'; pluginId: string };

/** Pure plugin lifecycle over the installed list. Throws plain errors;
 * the caller persists the returned list only on success. */
export function pluginLifecycle(
  plugins: PluginManifest[],
  action: PluginLifecycleOp,
): { plugins: PluginManifest[]; log: string[] } {
  switch (action.op) {
    case 'install': {
      if (plugins.some((p) => p.id === action.plugin.id))
        throw new Error(`Plugin already installed: ${action.plugin.id} (use update)`);
      return {
        plugins: [...plugins, { ...action.plugin, enabled: action.plugin.enabled !== false }],
        log: [`Installed ${action.plugin.name} ${action.plugin.version}`],
      };
    }
    case 'update': {
      const existing = plugins.find((p) => p.id === action.plugin.id);
      if (!existing) throw new Error(`Plugin not installed: ${action.plugin.id} (use install)`);
      if (compareVersions(action.plugin.version, existing.version) <= 0)
        throw new Error(
          `Update ${action.plugin.version} is not newer than installed ${existing.version}`,
        );
      return {
        plugins: plugins.map((p) =>
          p.id === action.plugin.id ? { ...action.plugin, enabled: existing.enabled !== false } : p,
        ),
        log: [`Updated ${action.plugin.name} ${existing.version} -> ${action.plugin.version}`],
      };
    }
    case 'remove': {
      if (!plugins.some((p) => p.id === action.pluginId))
        throw new Error(`Plugin not installed: ${action.pluginId}`);
      return {
        plugins: plugins.filter((p) => p.id !== action.pluginId),
        log: [`Removed ${action.pluginId}`],
      };
    }
    case 'enable':
    case 'disable': {
      if (!plugins.some((p) => p.id === action.pluginId))
        throw new Error(`Plugin not installed: ${action.pluginId}`);
      const enabled = action.op === 'enable';
      return {
        plugins: plugins.map((p) => (p.id === action.pluginId ? { ...p, enabled } : p)),
        log: [`${enabled ? 'Enabled' : 'Disabled'} ${action.pluginId}`],
      };
    }
  }
}

// --- API catalogue ---

export interface ScriptApiMember {
  name: string;
  kind: 'property' | 'method';
  detail: string;
  status: 'available' | 'status';
  procedure?: string | undefined;
}

export interface ScriptApiArea {
  id: string;
  label: string;
  object: string;
  members: ScriptApiMember[];
}

const prop = (name: string, detail: string, procedure?: string): ScriptApiMember => ({
  name,
  kind: 'property',
  detail,
  status: 'available',
  procedure,
});
const method = (name: string, detail: string, procedure?: string): ScriptApiMember => ({
  name,
  kind: 'method',
  detail,
  status: 'available',
  procedure,
});
const statusMember = (
  name: string,
  kind: 'property' | 'method',
  detail: string,
): ScriptApiMember => ({ name, kind, detail, status: 'status' });

export const SCRIPT_API_AREAS: ScriptApiArea[] = [
  {
    id: 'application',
    label: 'Application object',
    object: 'app',
    members: [
      prop('version', 'Dockflow Image API version string'),
      prop('apiVersion', 'Scripting API version (semver, major-gated for plugins)'),
      prop('documents', 'Open documents of the account (id, name, size, layer count)'),
      prop('activeDocument', 'The document the script runs against'),
      prop('fonts', 'Server font families available to type layers', 'image.fonts'),
      prop('preferences', 'Image preferences summary (units, history, performance)'),
      prop('foregroundColor / backgroundColor', 'Paint colours, readable and settable in-script'),
      method('executeAction(command)', 'Run a menu command by id', 'image.runAction'),
      method(
        'batch(actionId, documentIds)',
        'Batch / Image Processor over documents',
        'image.batchProcess',
      ),
      statusMember(
        'open(path) / saveAs(path)',
        'method',
        'File access goes through host-gated procedures, never the sandbox',
      ),
    ],
  },
  {
    id: 'document',
    label: 'Document object',
    object: 'app.activeDocument',
    members: [
      prop('name / width / height / resolution', 'Document geometry'),
      prop(
        'colorMode / bitDepth / profile',
        'Colour state (rgb/cmyk/lab/…, 8/16/32, working profile)',
      ),
      prop('layers / activeLayer / layer(name)', 'Layer stack and lookup'),
      prop('channels', 'Component channels for the mode + saved alpha channels'),
      prop('paths / guides / artboards', 'Saved work paths, guides, artboards'),
      prop('historyStates / layerComps', 'Edit-log + snapshot states; layer comps'),
      prop('metadata', 'Title/author/copyright/description/keywords'),
      prop('selection', 'Selection object (bounds + operations)'),
      method('resizeImage(w, h) / resizeCanvas(w, h, anchor)', 'Geometry changes'),
      method(
        'flatten() / convertMode(mode) / convertProfile(profile)',
        'Structure + colour conversion',
      ),
      method(
        'adjust(params) / applyFilter(filter, params)',
        'Destructive adjustment / filter on active layer',
      ),
      method('addLayer(name) / deleteLayer(name) / duplicateLayer(name)', 'Layer lifecycle'),
      method(
        'addGuide(orientation, position) / addArtboard(name, x, y, w, h)',
        'Guides + artboards',
      ),
      method('addChannel(name) / saveSelectionAsChannel(name)', 'Alpha channels'),
      method('addPath(name, points)', 'Saved work path from anchor points'),
      method('setMetadata(fields)', 'Write document metadata'),
    ],
  },
  {
    id: 'layer',
    label: 'Layer object',
    object: 'document.layers[i]',
    members: [
      prop('id / name / kind', 'raster/adjustment/fill/smart/text/shape/frame/generative'),
      prop('bounds', 'Alpha bounds computed server-side (x, y, width, height)'),
      prop('visible / opacity / fillOpacity / blendMode', 'Compositing state'),
      prop('locked / clipped / colorLabel', 'Lock, clipping mask, colour label'),
      prop('hasMask / maskEnabled / smartFilterCount', 'Mask + smart-filter stack summary'),
      prop('text / shape / adjustmentType', 'Parameterised layer payload summary'),
      method('rename(name) / remove() / duplicate()', 'Layer lifecycle'),
      method('setVisible(v) / setOpacity(o) / setFillOpacity(o)', 'Compositing setters'),
      method('setBlendMode(mode) / setLocked(v) / setColorLabel(label)', 'State setters'),
      method('applyFilter(filter, params)', 'Filter this layer destructively'),
    ],
  },
  {
    id: 'selection',
    label: 'Selection object',
    object: 'document.selection',
    members: [
      prop('bounds / feather / inverted', 'Current selection geometry (null bounds = none)'),
      method('selectRect(x, y, w, h) / selectEllipse(x, y, w, h)', 'Shape selections'),
      method('selectAll() / deselect() / invert()', 'Whole-canvas operations'),
      method('expand(px) / contract(px) / feather(px)', 'Selection modification'),
      method('fill(color) / stroke(color, width) / clear()', 'Paint or clear inside the selection'),
      method(
        'copy() / cut() / paste()',
        'Clipboard through the server apply loop; paste makes a layer',
      ),
      method('saveAsChannel(name) / loadChannel(name)', 'Selection ⇄ alpha channel'),
    ],
  },
  {
    id: 'channel-path',
    label: 'Channel & path objects',
    object: 'document.channels[i] / document.paths[i]',
    members: [
      prop('channel.name / channel.kind', 'Component (red/green/blue/…) or alpha'),
      method('channel.loadAsSelection()', 'Alpha channel becomes the selection'),
      method('channel.remove()', 'Delete an alpha channel (component channels refuse)'),
      prop('path.name / path.points', 'Saved work path anchors'),
      method('path.toSelection()', 'Path becomes the selection'),
      method('path.remove()', 'Delete a saved path'),
      statusMember(
        'strokePath / fillPath from script',
        'method',
        'Available as image.strokePath procedure; script op is status',
      ),
    ],
  },
  {
    id: 'guides-artboards',
    label: 'Guides & artboards',
    object: 'document.guides / document.artboards',
    members: [
      prop('guides[]', 'Orientation + position, persisted in the document'),
      prop('artboards[]', 'Name + rect, persisted in the document'),
      method('addGuide / removeGuide(index)', 'Guide lifecycle'),
      method('addArtboard / removeArtboard(name)', 'Artboard lifecycle'),
    ],
  },
  {
    id: 'history-comps',
    label: 'History states & layer comps',
    object: 'document.historyStates / document.layerComps',
    members: [
      prop('historyStates[]', 'Label + time from edit log and snapshots'),
      prop('layerComps[]', 'Comp names with captured layer count'),
      statusMember(
        'historyStates[i].restore()',
        'method',
        'History jump is a panel/procedure surface (image.historyJump)',
      ),
    ],
  },
  {
    id: 'metadata',
    label: 'Metadata',
    object: 'document.metadata',
    members: [
      prop('title / author / copyright / description / keywords', 'Document metadata fields'),
      method('setMetadata(fields)', 'Merge-write metadata, persisted in the document'),
    ],
  },
  {
    id: 'events',
    label: 'Events & script-events manager',
    object: 'scriptEvents bindings',
    members: [
      prop(
        'openDocument / saveDocument / closeDocument / newDocument',
        'Document lifecycle events',
      ),
      prop('exportDocument / printDocument', 'Output events'),
      prop('layerCreated / layerDeleted / selectionChanged / historyChanged', 'Edit events'),
      method(
        'triggerScriptEvent(event)',
        'Run bound actions/scripts for an event',
        'image.triggerScriptEvent',
      ),
    ],
  },
  {
    id: 'plugins',
    label: 'Plugin kinds & lifecycle',
    object: 'plugin manifest',
    members: [
      prop('kind: filter', 'Declarative steps applied on run; needs document.write'),
      prop('kind: file-format', 'Export format provider; needs export'),
      prop('kind: automation', 'Automation steps; needs document.write'),
      prop('kind: panel', 'Declarative panel descriptor; needs panel'),
      prop('apiVersion / permissions / enabled', 'Version gate, permission allowlist, enable flag'),
      method(
        'install / update / remove / enable / disable',
        'Lifecycle ops with version checks',
        'image.pluginLifecycle',
      ),
      method(
        'runPlugin(pluginId)',
        'Permission-gated, crash-isolated execution',
        'image.runPlugin',
      ),
      statusMember(
        'native / UXP plugin code',
        'property',
        'Declarative sandboxed plugins only; marketplace is status',
      ),
    ],
  },
  {
    id: 'generator-droplet',
    label: 'Generator & droplet API',
    object: 'batch presets',
    members: [
      method(
        'batchProcess(ids, formats, naming)',
        'Image Processor with naming tokens + serial',
        'image.batchProcess',
      ),
      method(
        'runDroplet(dropletId, ids)',
        'Saved droplet preset over documents',
        'image.runDroplet',
      ),
      prop('naming tokens {name} {serial} {width} {height} {date}', 'Generator-style asset naming'),
      statusMember(
        'live asset generation on save',
        'property',
        'Batch/droplet run on demand; watch-mode generation is status',
      ),
    ],
  },
];

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchScriptApi(query: string): ScriptApiArea[] {
  const q = fold(query.trim());
  if (!q) return SCRIPT_API_AREAS;
  return SCRIPT_API_AREAS.map((area) => ({
    ...area,
    members: area.members.filter((m) =>
      fold(`${area.label} ${area.object} ${m.name} ${m.detail}`).includes(q),
    ),
  })).filter((area) => area.members.length > 0 || fold(area.label).includes(q));
}

export function scriptApiSummary(areas: ScriptApiArea[] = SCRIPT_API_AREAS) {
  const members = areas.flatMap((a) => a.members);
  return {
    apiVersion: SCRIPT_API_VERSION,
    areas: areas.length,
    members: members.length,
    available: members.filter((m) => m.status === 'available').length,
    status: members.filter((m) => m.status === 'status').length,
    permissions: [...PLUGIN_PERMISSIONS],
  };
}
