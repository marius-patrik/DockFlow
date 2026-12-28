import { createContext, runInContext } from 'node:vm';
import sharp from 'sharp';
import {
  type AutomationStep,
  batchFileName,
  bindingsForEvent,
  type PluginManifest,
  SCRIPT_EVENTS,
  validatePluginManifest,
} from '../lib/image-automation';
import {
  missingPermissions,
  pluginLifecycle,
  SCRIPT_API_AREAS,
  SCRIPT_API_VERSION,
} from '../lib/image-scripting';
import { applyAutomationStep } from './image-automation';
import {
  blankLayer,
  createDocument,
  fillLayer,
  type ImageDocument,
  type ImageLayer,
  newId,
  resizeCanvas,
  selectionMask,
} from './image-core';

/** Image slice 22 (§37): scripting / plugin API engine. Scripts run in a
 * node:vm context with no host objects; the full object model is defined
 * inside the context and records declarative ops, which the server applies
 * to a clone through the same step engine as actions — a failing script or
 * plugin leaves the document byte-identical (crash isolation). */

export interface ScriptExtras {
  documents?: { id: string; name: string; width: number; height: number; layers: number }[];
  fonts?: string[];
  preferences?: Record<string, unknown>;
}

export interface ScriptResult {
  doc: ImageDocument;
  log: string[];
  operations: string[];
}

type ScriptOp = { kind: string; [key: string]: unknown };

const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
};
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');

async function layerBounds(layer: ImageLayer, doc: ImageDocument) {
  try {
    const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let minX = info.width;
    let minY = info.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < info.height; y++)
      for (let x = 0; x < info.width; x++)
        if (data[(y * info.width + x) * 4 + 3]! > 0) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
    if (maxX < 0) return { x: 0, y: 0, width: 0, height: 0 };
    return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  } catch {
    return { x: 0, y: 0, width: doc.width, height: doc.height };
  }
}

const COMPONENT_CHANNELS: Record<string, string[]> = {
  rgb: ['red', 'green', 'blue'],
  cmyk: ['cyan', 'magenta', 'yellow', 'black'],
  lab: ['lightness', 'a', 'b'],
  grayscale: ['gray'],
  indexed: ['index'],
  duotone: ['ink'],
  bitmap: ['bitmap'],
  multichannel: ['channel-1'],
};

export async function scriptDocumentSummary(doc: ImageDocument) {
  const layers = [];
  for (const layer of doc.layers)
    layers.push({
      id: layer.id,
      name: layer.name,
      kind: layer.kind ?? 'raster',
      visible: layer.visible,
      opacity: layer.opacity,
      fillOpacity: layer.fillOpacity ?? 1,
      blendMode: layer.blendMode,
      locked: layer.locked === true,
      clipped: layer.clipped === true,
      colorLabel: layer.colorLabel ?? null,
      hasMask: Boolean(layer.maskPngBase64),
      maskEnabled: layer.maskEnabled !== false,
      smartFilterCount: layer.smartFilters?.length ?? 0,
      text: layer.text ? { content: layer.text.text.slice(0, 200) } : null,
      shape: layer.shape ? { shape: layer.shape.shape } : null,
      adjustmentType: layer.adjustment?.type ?? null,
      bounds: await layerBounds(layer, doc),
    });
  const mode = doc.colorMode ?? 'rgb';
  return {
    id: doc.id,
    name: doc.name,
    width: doc.width,
    height: doc.height,
    resolution: doc.resolution ?? 72,
    colorMode: mode,
    bitDepth: doc.bitDepth ?? 8,
    profile: doc.profile ?? 'srgb',
    layers,
    channels: [
      ...(COMPONENT_CHANNELS[mode] ?? COMPONENT_CHANNELS.rgb!).map((name) => ({
        name,
        kind: 'component',
      })),
      ...(doc.channels ?? []).map((c) => ({ name: c.name, kind: 'alpha' })),
    ],
    paths: (doc.paths ?? []).map((p) => ({
      name: p.name,
      closed: p.closed,
      points: p.points.map((pt) => ({ x: pt.x, y: pt.y })),
    })),
    guides: doc.guides ?? [],
    artboards: doc.artboards ?? [],
    historyStates: [
      ...(doc.editLog ?? []).map((e) => ({ label: e.action, at: e.at })),
      ...(doc.snapshots ?? []).map((s) => ({ label: `Snapshot: ${s.name}`, at: s.createdAt })),
    ],
    layerComps: (doc.comps ?? []).map((c) => ({
      name: c.name,
      layers: Object.keys(c.state).length,
    })),
    metadata: doc.metadata ?? {},
    selection: doc.selection
      ? {
          bounds: {
            x: doc.selection.x,
            y: doc.selection.y,
            width: doc.selection.width,
            height: doc.selection.height,
          },
          kind: doc.selection.kind,
          feather: doc.selection.feather ?? 0,
          inverted: doc.selection.inverted === true,
        }
      : null,
  };
}

const BOOTSTRAP = `
const __ops = [];
const __log = [];
const console = { log: (...a) => __log.push(a.map(String).join(' ')) };
const __doc = __summary;
const __op = (kind, fields) => __ops.push({ kind, ...(fields || {}) });
function __layerObject(data) {
  if (!data) return null;
  return {
    ...data,
    rename(name) { __op('renameLayer', { layerName: data.name, newName: name }); },
    remove() { __op('deleteLayer', { layerName: data.name }); },
    duplicate() { __op('duplicateLayer', { layerName: data.name }); },
    setVisible(v) { __op('layerVisibility', { layerName: data.name, visible: !!v }); },
    setOpacity(o) { __op('layerOpacity', { layerName: data.name, opacity: o }); },
    setFillOpacity(o) { __op('layerFillOpacity', { layerName: data.name, opacity: o }); },
    setBlendMode(mode) { __op('layerBlendMode', { layerName: data.name, mode }); },
    setLocked(v) { __op('layerLocked', { layerName: data.name, locked: !!v }); },
    setColorLabel(label) { __op('layerColorLabel', { layerName: data.name, label }); },
    applyFilter(filter, params) { __op('layerFilter', { layerName: data.name, filter, params: params || {} }); },
  };
}
function __selectionObject() {
  const sel = __doc.selection;
  return {
    bounds: sel ? sel.bounds : null,
    kind: sel ? sel.kind : null,
    feather: sel ? sel.feather : 0,
    inverted: sel ? sel.inverted : false,
    selectRect(x, y, width, height) { __op('selectRect', { x, y, width, height }); },
    selectEllipse(x, y, width, height) { __op('selectEllipse', { x, y, width, height }); },
    selectAll() { __op('selectAll'); },
    deselect() { __op('deselect'); },
    invert() { __op('invertSelection'); },
    expand(px) { __op('expandSelection', { px }); },
    contract(px) { __op('contractSelection', { px }); },
    featherSelection(px) { __op('featherSelection', { px }); },
    fill(color) { __op('fillSelection', { color }); },
    stroke(color, width) { __op('strokeSelection', { color, width }); },
    clear() { __op('clearSelection'); },
    copy() { __op('copySelection'); },
    cut() { __op('cutSelection'); },
    paste() { __op('pasteSelection'); },
    saveAsChannel(name) { __op('saveSelectionChannel', { name }); },
    loadChannel(name) { __op('loadChannel', { name }); },
  };
}
const __document = {
  ...__doc,
  layers: __doc.layers.map(__layerObject),
  get activeLayer() { return this.layers[this.layers.length - 1] || null; },
  layer(name) { return this.layers.find((l) => l.name === name) || null; },
  selection: __selectionObject(),
  channels: __doc.channels.map((c) => ({
    ...c,
    loadAsSelection() { __op('loadChannel', { name: c.name }); },
    remove() { __op('deleteChannel', { name: c.name }); },
  })),
  paths: __doc.paths.map((p) => ({
    ...p,
    toSelection() { __op('pathToSelection', { name: p.name }); },
    remove() { __op('deletePath', { name: p.name }); },
  })),
  resizeImage(width, height) { __op('resize', { width, height }); },
  resizeCanvas(width, height, anchor) { __op('resizeCanvas', { width, height, anchor }); },
  flatten() { __op('flatten'); },
  convertMode(mode) { __op('convertMode', { mode }); },
  convertProfile(profile) { __op('convertProfile', { profile }); },
  adjust(params) { __op('adjust', params || {}); },
  applyFilter(filter, params) { __op('filter', { filter, params: params || {} }); },
  addLayer(name) { __op('addLayer', { name }); },
  deleteLayer(name) { __op('deleteLayer', { layerName: name }); },
  duplicateLayer(name) { __op('duplicateLayer', { layerName: name }); },
  setLayerVisibility(name, visible) { __op('layerVisibility', { layerName: name, visible: !!visible }); },
  setLayerOpacity(name, opacity) { __op('layerOpacity', { layerName: name, opacity }); },
  renameLayer(name, newName) { __op('renameLayer', { layerName: name, newName }); },
  addGuide(orientation, position) { __op('addGuide', { orientation, position }); },
  removeGuide(index) { __op('removeGuide', { index }); },
  addArtboard(name, x, y, width, height) { __op('addArtboard', { name, x, y, width, height }); },
  removeArtboard(name) { __op('removeArtboard', { name }); },
  addChannel(name) { __op('saveSelectionChannel', { name }); },
  saveSelectionAsChannel(name) { __op('saveSelectionChannel', { name }); },
  addPath(name, points) { __op('addPath', { name, points }); },
  pathToSelection(name) { __op('pathToSelection', { name }); },
  loadChannel(name) { __op('loadChannel', { name }); },
  setMetadata(fields) { __op('setMetadata', { fields: fields || {} }); },
  menuItem(command) { __op('menuItem', { command }); },
};
const app = {
  version: __extras.version,
  apiVersion: __extras.apiVersion,
  documents: __extras.documents,
  fonts: __extras.fonts,
  preferences: __extras.preferences,
  foregroundColor: { r: 0, g: 0, b: 0 },
  backgroundColor: { r: 255, g: 255, b: 255 },
  activeDocument: __document,
  executeAction(command) { __op('menuItem', { command }); },
  batch(actionId, documentIds) { __op('batch', { actionId, documentIds }); },
};
`;

function layerByName(doc: ImageDocument, name: unknown): ImageLayer {
  const layer = doc.layers.find((l) => l.name === name) ?? doc.layers[doc.layers.length - 1];
  if (!layer) throw new Error(`Layer not found: ${String(name)}`);
  return layer;
}

function parseColor(value: unknown): { r: number; g: number; b: number } {
  if (typeof value === 'string') {
    const hex = value.replace('#', '');
    if (/^[0-9a-f]{6}$/i.test(hex))
      return {
        r: Number.parseInt(hex.slice(0, 2), 16),
        g: Number.parseInt(hex.slice(2, 4), 16),
        b: Number.parseInt(hex.slice(4, 6), 16),
      };
  }
  const c = (value ?? {}) as Record<string, unknown>;
  return {
    r: Math.round(clamp(c.r, 0, 255, 0)),
    g: Math.round(clamp(c.g, 0, 255, 0)),
    b: Math.round(clamp(c.b, 0, 255, 0)),
  };
}

async function paintSelection(
  doc: ImageDocument,
  mode: 'fill' | 'clear' | 'stroke',
  color: { r: number; g: number; b: number },
  strokeWidth = 1,
): Promise<ImageDocument> {
  const layer = doc.layers[doc.layers.length - 1];
  if (!layer) throw new Error('No layer to paint on');
  if (mode === 'fill') {
    const filled = await fillLayer(layer, doc, color, 1);
    doc.layers[doc.layers.length - 1] = filled;
    return doc;
  }
  const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const mask = selectionMask(doc);
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= info.width || y >= info.height
      ? 0
      : mask
        ? mask[y * info.width + x]!
        : 1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const a = at(x, y);
      if (a <= 0) continue;
      const i = (y * info.width + x) * 4;
      if (mode === 'clear') {
        data[i + 3] = Math.round(data[i + 3]! * (1 - a));
      } else {
        // Stroke: selected pixels within strokeWidth of unselected space.
        let edge = false;
        for (let d = 1; d <= strokeWidth && !edge; d++)
          edge =
            at(x - d, y) < 0.5 || at(x + d, y) < 0.5 || at(x, y - d) < 0.5 || at(x, y + d) < 0.5;
        if (edge) {
          data[i] = color.r;
          data[i + 1] = color.g;
          data[i + 2] = color.b;
          data[i + 3] = Math.max(data[i + 3]!, Math.round(255 * a));
        }
      }
    }
  layer.pngBase64 = (
    await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
  return doc;
}

function morphSelection(doc: ImageDocument, px: number): void {
  const sel = doc.selection;
  if (!sel) throw new Error('No selection to modify');
  const amount = Math.round(clamp(px, -1000, 1000, 0));
  if (sel.kind === 'rect' || sel.kind === 'ellipse') {
    sel.x -= amount;
    sel.y -= amount;
    sel.width = Math.max(1, sel.width + amount * 2);
    sel.height = Math.max(1, sel.height + amount * 2);
    return;
  }
  const mask = selectionMask(doc);
  if (!mask) return;
  const steps = Math.min(50, Math.abs(amount));
  let current = mask;
  for (let s = 0; s < steps; s++) {
    const next = new Float32Array(current.length);
    for (let y = 0; y < doc.height; y++)
      for (let x = 0; x < doc.width; x++) {
        const neighbours = [
          current[y * doc.width + x]!,
          x > 0 ? current[y * doc.width + x - 1]! : 0,
          x < doc.width - 1 ? current[y * doc.width + x + 1]! : 0,
          y > 0 ? current[(y - 1) * doc.width + x]! : 0,
          y < doc.height - 1 ? current[(y + 1) * doc.width + x]! : 0,
        ];
        next[y * doc.width + x] = amount > 0 ? Math.max(...neighbours) : Math.min(...neighbours);
      }
    current = next;
  }
  doc.selection = {
    kind: 'mask',
    x: 0,
    y: 0,
    width: doc.width,
    height: doc.height,
    maskAlphaBase64: Buffer.from(current.map((v) => Math.round(v * 255))).toString('base64'),
  };
}

interface ApplyState {
  clipboard: { pngBase64: string; x: number; y: number } | null;
}

async function applyScriptOp(
  doc: ImageDocument,
  op: ScriptOp,
  state: ApplyState,
  log: string[],
): Promise<ImageDocument> {
  switch (op.kind) {
    case 'adjust':
    case 'filter':
    case 'resize':
    case 'convertMode':
    case 'convertProfile':
    case 'flatten':
    case 'menuItem':
    case 'layerVisibility':
    case 'layerOpacity':
    case 'duplicateLayer':
    case 'renameLayer':
      return applyAutomationStep(doc, op as AutomationStep, log);
    case 'layerFilter': {
      const layer = layerByName(doc, op.layerName);
      const top = doc.layers[doc.layers.length - 1]!;
      doc.layers[doc.layers.length - 1] = layer;
      const out = await applyAutomationStep(
        doc,
        { kind: 'filter', filter: str(op.filter, 80), params: (op.params ?? {}) as never },
        log,
      );
      const filtered = out.layers[out.layers.length - 1]!;
      out.layers[out.layers.length - 1] = top === layer ? filtered : top;
      const index = out.layers.findIndex((l) => l.id === layer.id);
      if (index >= 0 && top !== layer) out.layers[index] = filtered;
      return out;
    }
    case 'resizeCanvas':
      return resizeCanvas(
        doc,
        Math.round(clamp(op.width, 1, 30000, doc.width)),
        Math.round(clamp(op.height, 1, 30000, doc.height)),
        (['nw', 'n', 'ne', 'w', 'center', 'e', 'sw', 's', 'se'].includes(str(op.anchor))
          ? str(op.anchor)
          : 'center') as never,
      );
    case 'addLayer':
      doc.layers.push(await blankLayer(doc, str(op.name, 120) || `Layer ${doc.layers.length + 1}`));
      return doc;
    case 'deleteLayer': {
      if (doc.layers.length <= 1) throw new Error('Cannot delete the only layer');
      const layer = layerByName(doc, op.layerName);
      doc.layers = doc.layers.filter((l) => l.id !== layer.id);
      return doc;
    }
    case 'layerFillOpacity':
      layerByName(doc, op.layerName).fillOpacity = clamp(op.opacity, 0, 1, 1);
      return doc;
    case 'layerBlendMode': {
      const mode = str(op.mode, 40);
      const valid = [
        'normal',
        'dissolve',
        'darken',
        'multiply',
        'color-burn',
        'linear-burn',
        'darker-color',
        'lighten',
        'screen',
        'color-dodge',
        'linear-dodge',
        'lighter-color',
        'overlay',
        'soft-light',
        'hard-light',
        'vivid-light',
        'linear-light',
        'pin-light',
        'hard-mix',
        'difference',
        'exclusion',
        'subtract',
        'divide',
        'hue',
        'saturation',
        'color',
        'luminosity',
        'behind',
        'clear',
      ];
      if (!valid.includes(mode)) throw new Error(`Unknown blend mode: ${mode}`);
      layerByName(doc, op.layerName).blendMode = mode as ImageLayer['blendMode'];
      return doc;
    }
    case 'layerLocked':
      layerByName(doc, op.layerName).locked = op.locked === true;
      return doc;
    case 'layerColorLabel':
      layerByName(doc, op.layerName).colorLabel = str(op.label, 40) || null;
      return doc;
    case 'selectRect':
    case 'selectEllipse':
      doc.selection = {
        kind: op.kind === 'selectRect' ? 'rect' : 'ellipse',
        x: Math.round(clamp(op.x, -10000, 30000, 0)),
        y: Math.round(clamp(op.y, -10000, 30000, 0)),
        width: Math.max(1, Math.round(clamp(op.width, 1, 30000, 1))),
        height: Math.max(1, Math.round(clamp(op.height, 1, 30000, 1))),
      };
      return doc;
    case 'selectAll':
      doc.selection = { kind: 'rect', x: 0, y: 0, width: doc.width, height: doc.height };
      return doc;
    case 'deselect':
      doc.selection = null;
      return doc;
    case 'invertSelection':
      if (!doc.selection) throw new Error('No selection to invert');
      doc.selection = { ...doc.selection, inverted: !doc.selection.inverted };
      return doc;
    case 'expandSelection':
      morphSelection(doc, Math.abs(clamp(op.px, 0, 1000, 0)));
      return doc;
    case 'contractSelection':
      morphSelection(doc, -Math.abs(clamp(op.px, 0, 1000, 0)));
      return doc;
    case 'featherSelection':
      if (!doc.selection) throw new Error('No selection to feather');
      doc.selection = { ...doc.selection, feather: clamp(op.px, 0, 250, 0) };
      return doc;
    case 'fillSelection':
      return paintSelection(doc, 'fill', parseColor(op.color));
    case 'strokeSelection':
      return paintSelection(
        doc,
        'stroke',
        parseColor(op.color),
        Math.round(clamp(op.width, 1, 100, 1)),
      );
    case 'clearSelection':
      return paintSelection(doc, 'clear', { r: 0, g: 0, b: 0 });
    case 'copySelection':
    case 'cutSelection': {
      const layer = doc.layers[doc.layers.length - 1];
      if (!layer) throw new Error('No layer to copy from');
      const sel = doc.selection;
      const x = Math.max(0, Math.floor(sel?.x ?? 0));
      const y = Math.max(0, Math.floor(sel?.y ?? 0));
      const width = Math.min(doc.width - x, Math.ceil(sel?.width ?? doc.width));
      const height = Math.min(doc.height - y, Math.ceil(sel?.height ?? doc.height));
      const png = await sharp(Buffer.from(layer.pngBase64, 'base64'))
        .extract({ left: x, top: y, width: Math.max(1, width), height: Math.max(1, height) })
        .png()
        .toBuffer();
      state.clipboard = { pngBase64: png.toString('base64'), x, y };
      if (op.kind === 'cutSelection') return paintSelection(doc, 'clear', { r: 0, g: 0, b: 0 });
      return doc;
    }
    case 'pasteSelection': {
      if (!state.clipboard) throw new Error('Clipboard is empty (copy first)');
      const layer = await blankLayer(doc, 'Pasted Layer');
      layer.pngBase64 = (
        await sharp({
          create: {
            width: doc.width,
            height: doc.height,
            channels: 4,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          },
        })
          .composite([
            {
              input: Buffer.from(state.clipboard.pngBase64, 'base64'),
              left: state.clipboard.x,
              top: state.clipboard.y,
            },
          ])
          .png()
          .toBuffer()
      ).toString('base64');
      doc.layers.push(layer);
      return doc;
    }
    case 'saveSelectionChannel': {
      const mask = selectionMask(doc);
      const alpha = mask
        ? Buffer.from(mask.map((v) => Math.round(v * 255)))
        : Buffer.alloc(doc.width * doc.height, 255);
      const name = str(op.name, 120) || `Alpha ${(doc.channels?.length ?? 0) + 1}`;
      doc.channels = [
        ...(doc.channels ?? []).filter((c) => c.name !== name),
        {
          id: newId(),
          name,
          width: doc.width,
          height: doc.height,
          alphaBase64: alpha.toString('base64'),
        },
      ];
      return doc;
    }
    case 'loadChannel': {
      const channel = (doc.channels ?? []).find((c) => c.name === op.name);
      if (!channel)
        throw new Error(
          `Alpha channel not found: ${str(op.name)} (component channels are read-only)`,
        );
      doc.selection = {
        kind: 'mask',
        x: 0,
        y: 0,
        width: channel.width,
        height: channel.height,
        maskAlphaBase64: channel.alphaBase64,
      };
      return doc;
    }
    case 'deleteChannel': {
      if (!(doc.channels ?? []).some((c) => c.name === op.name))
        throw new Error(`Alpha channel not found: ${str(op.name)}`);
      doc.channels = (doc.channels ?? []).filter((c) => c.name !== op.name);
      return doc;
    }
    case 'addPath': {
      const points = (Array.isArray(op.points) ? op.points : []).slice(0, 1000).map((p) => {
        const pt = (p ?? {}) as Record<string, unknown>;
        return { x: clamp(pt.x, -10000, 30000, 0), y: clamp(pt.y, -10000, 30000, 0) };
      });
      if (points.length < 2) throw new Error('A path needs at least two points');
      const name = str(op.name, 120) || `Path ${(doc.paths?.length ?? 0) + 1}`;
      doc.paths = [
        ...(doc.paths ?? []).filter((p) => p.name !== name),
        { id: newId(), name, points, closed: true },
      ];
      return doc;
    }
    case 'pathToSelection': {
      const path = (doc.paths ?? []).find((p) => p.name === op.name);
      if (!path) throw new Error(`Path not found: ${str(op.name)}`);
      const xs = path.points.map((p) => p.x);
      const ys = path.points.map((p) => p.y);
      doc.selection = {
        kind: 'polygon',
        x: Math.floor(Math.min(...xs)),
        y: Math.floor(Math.min(...ys)),
        width: Math.ceil(Math.max(...xs) - Math.min(...xs)),
        height: Math.ceil(Math.max(...ys) - Math.min(...ys)),
        points: path.points.map((p) => ({ x: p.x, y: p.y })),
      };
      return doc;
    }
    case 'deletePath':
      if (!(doc.paths ?? []).some((p) => p.name === op.name))
        throw new Error(`Path not found: ${str(op.name)}`);
      doc.paths = (doc.paths ?? []).filter((p) => p.name !== op.name);
      return doc;
    case 'addGuide': {
      const orientation: 'horizontal' | 'vertical' =
        op.orientation === 'vertical' ? 'vertical' : 'horizontal';
      doc.guides = [
        ...(doc.guides ?? []),
        { id: newId(), orientation, position: clamp(op.position, -10000, 30000, 0) },
      ].slice(0, 200);
      return doc;
    }
    case 'removeGuide': {
      const index = Math.round(clamp(op.index, 0, 10000, -1));
      if (!doc.guides?.[index]) throw new Error(`Guide not found at index ${index}`);
      doc.guides = doc.guides.filter((_, i) => i !== index);
      return doc;
    }
    case 'addArtboard': {
      const name = str(op.name, 120) || `Artboard ${(doc.artboards?.length ?? 0) + 1}`;
      doc.artboards = [
        ...(doc.artboards ?? []).filter((a) => a.name !== name),
        {
          id: newId(),
          name,
          x: clamp(op.x, -30000, 30000, 0),
          y: clamp(op.y, -30000, 30000, 0),
          width: Math.max(1, clamp(op.width, 1, 30000, doc.width)),
          height: Math.max(1, clamp(op.height, 1, 30000, doc.height)),
        },
      ].slice(0, 100);
      return doc;
    }
    case 'removeArtboard':
      if (!(doc.artboards ?? []).some((a) => a.name === op.name))
        throw new Error(`Artboard not found: ${str(op.name)}`);
      doc.artboards = (doc.artboards ?? []).filter((a) => a.name !== op.name);
      return doc;
    case 'setMetadata': {
      const fields = (op.fields ?? {}) as Record<string, unknown>;
      const next = { ...(doc.metadata ?? {}) };
      for (const key of ['title', 'author', 'copyright', 'description'] as const)
        if (typeof fields[key] === 'string') next[key] = str(fields[key], 500);
      if (Array.isArray(fields.keywords))
        next.keywords = fields.keywords
          .filter((k): k is string => typeof k === 'string')
          .map((k) => k.slice(0, 80))
          .slice(0, 50);
      doc.metadata = next;
      return doc;
    }
    case 'batch':
      log.push(
        `Batch requested: action ${str(op.actionId, 120) || '(none)'} over ${
          Array.isArray(op.documentIds) ? op.documentIds.length : 0
        } documents (run via image.batchProcess)`,
      );
      return doc;
    default:
      throw new Error(`Unknown script operation: ${op.kind}`);
  }
}

/** Run a script against the full object model. Atomic: ops apply to a
 * clone, so any failure leaves the caller's document untouched. */
export async function runImageScript(
  doc: ImageDocument,
  script: string,
  extras: ScriptExtras = {},
): Promise<ScriptResult> {
  if (script.length > 100_000) throw new Error('Script too large (100k limit)');
  const summary = await scriptDocumentSummary(doc);
  const context = createContext(Object.create(null));
  const injected = {
    __summary: summary,
    __extras: {
      version: `Dockflow Image ${SCRIPT_API_VERSION}`,
      apiVersion: SCRIPT_API_VERSION,
      documents: extras.documents ?? [
        {
          id: doc.id,
          name: doc.name,
          width: doc.width,
          height: doc.height,
          layers: doc.layers.length,
        },
      ],
      fonts: extras.fonts ?? [],
      preferences: extras.preferences ?? {},
    },
  };
  // Summary/extras enter as JSON text parsed inside the context, so no
  // host object (or prototype chain) is reachable from script code.
  const prelude = `const __summary = JSON.parse(${JSON.stringify(JSON.stringify(injected.__summary))});\nconst __extras = JSON.parse(${JSON.stringify(JSON.stringify(injected.__extras))});\n`;
  let result: string;
  try {
    result = runInContext(
      `${prelude}${BOOTSTRAP}\n;(() => { ${script}\n })();\nJSON.stringify({ ops: __ops, log: __log })`,
      context,
      { timeout: 2000 },
    ) as string;
  } catch (error) {
    throw new Error(`Script failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = JSON.parse(result) as { ops: ScriptOp[]; log: string[] };
  if (parsed.ops.length > 500) throw new Error('Script produced too many operations (500 limit)');
  let current = structuredClone(doc);
  const operations: string[] = [];
  const log = [...parsed.log.slice(0, 200)];
  const state: ApplyState = { clipboard: null };
  for (const op of parsed.ops) {
    current = await applyScriptOp(current, op, state, log);
    operations.push(op.kind);
  }
  return { doc: current, log: log.slice(0, 200), operations };
}

/** Permission-gated, crash-isolated plugin execution (§37). */
export async function runPlugin(
  doc: ImageDocument,
  plugin: PluginManifest,
): Promise<{
  doc: ImageDocument;
  log: string[];
  ok: boolean;
  error?: string | undefined;
  exportFormat?: string | undefined;
}> {
  const log: string[] = [`Plugin ${plugin.name} ${plugin.version} (${plugin.kind})`];
  if (plugin.enabled === false)
    return { doc, log, ok: false, error: `Plugin is disabled: ${plugin.name}` };
  const missing = missingPermissions(plugin);
  if (missing.length)
    return {
      doc,
      log,
      ok: false,
      error: `Plugin lacks permission: ${missing.join(', ')}`,
    };
  try {
    if (plugin.kind === 'file-format') return { doc, log, ok: true, exportFormat: plugin.format };
    if (plugin.kind === 'panel') {
      log.push(`Panel plugin descriptor: ${plugin.panel?.title ?? plugin.name}`);
      return { doc, log, ok: true };
    }
    let current = structuredClone(doc);
    for (const step of plugin.steps ?? []) current = await applyAutomationStep(current, step, log);
    return { doc: current, log, ok: true };
  } catch (error) {
    return {
      doc,
      log,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// --- Verification probes (§37) ---

export interface ScriptApiProbeResult {
  id: string;
  label: string;
  pass: boolean;
  evidence: string;
}

async function fixtureDocument(): Promise<ImageDocument> {
  const doc = await createDocument('scripting-fixture', 64, 48, { background: 'white' });
  doc.layers[0]!.name = 'Background';
  const top = await blankLayer(doc, 'Paint');
  doc.layers.push(top);
  doc.editLog = [{ at: '2026-12-27T00:00:00.000Z', action: 'Open' }];
  doc.comps = [
    {
      id: 'comp-1',
      name: 'Default',
      state: { [doc.layers[0]!.id]: { visible: true, opacity: 1 } },
    },
  ];
  return doc;
}

const PROBES: {
  id: string;
  label: string;
  run: (doc: ImageDocument) => Promise<string>;
}[] = [
  {
    id: 'application',
    label: 'Application object',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `console.log(app.apiVersion, app.documents.length, app.activeDocument.name);
         app.foregroundColor = { r: 255, g: 0, b: 0 };
         app.executeAction('image.invert');`,
        { fonts: ['DejaVu Sans'] },
      );
      if (!r.log[0]?.includes(SCRIPT_API_VERSION)) throw new Error('apiVersion missing');
      if (!r.operations.includes('menuItem')) throw new Error('executeAction did not record');
      return r.log[0]!;
    },
  },
  {
    id: 'document',
    label: 'Document object',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const d = app.activeDocument;
         console.log(d.width, d.height, d.colorMode, d.layers.length, d.channels.map(c=>c.name).join(','));
         d.addGuide('vertical', 16); d.addArtboard('Hero', 0, 0, 64, 48);
         d.setMetadata({ title: 'Fixture', author: 'Assistant', keywords: ['dockflow'] });`,
      );
      if (r.doc.guides?.length !== 1 || r.doc.artboards?.length !== 1)
        throw new Error('guide/artboard not persisted');
      if (r.doc.metadata?.title !== 'Fixture') throw new Error('metadata not persisted');
      return `${r.log[0]}; guide+artboard+metadata persisted`;
    },
  },
  {
    id: 'layer',
    label: 'Layer object',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const layer = app.activeDocument.layer('Paint');
         console.log(layer.kind, layer.bounds.width, layer.blendMode);
         layer.setOpacity(0.5); layer.setBlendMode('multiply');
         layer.setFillOpacity(0.8); layer.setColorLabel('red'); layer.rename('Paint 2');`,
      );
      const layer = r.doc.layers.find((l) => l.name === 'Paint 2');
      if (!layer || layer.opacity !== 0.5 || layer.blendMode !== 'multiply')
        throw new Error('layer setters did not apply');
      return `${r.log[0]}; opacity/blend/fill/label/rename applied`;
    },
  },
  {
    id: 'selection',
    label: 'Selection object',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const s = app.activeDocument.selection;
         s.selectRect(4, 4, 20, 16); s.expand(2); s.featherSelection(1);
         s.fill('#ff0000'); s.copy(); s.paste();`,
      );
      if (r.doc.selection?.width !== 24) throw new Error('expand did not grow selection');
      if (!r.doc.layers.some((l) => l.name === 'Pasted Layer'))
        throw new Error('paste did not create a layer');
      return 'select/expand/feather/fill/copy/paste applied';
    },
  },
  {
    id: 'channel-path',
    label: 'Channel & path objects',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const d = app.activeDocument;
         d.selection.selectEllipse(8, 8, 24, 24);
         d.saveSelectionAsChannel('Subject');
         d.selection.deselect();
         d.addPath('Triangle', [{x:4,y:4},{x:40,y:4},{x:22,y:36}]);
         d.pathToSelection('Triangle');`,
      );
      if (!r.doc.channels?.some((c) => c.name === 'Subject'))
        throw new Error('alpha channel not saved');
      if (r.doc.selection?.kind !== 'polygon') throw new Error('path did not become selection');
      const loaded = await runImageScript(
        r.doc,
        `app.activeDocument.channels.find(c=>c.name==='Subject').loadAsSelection();`,
      );
      if (loaded.doc.selection?.kind !== 'mask')
        throw new Error('channel did not load as selection');
      return 'alpha channel save/load + path to selection applied';
    },
  },
  {
    id: 'guides-artboards',
    label: 'Guides & artboards',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const d = app.activeDocument;
         d.addGuide('horizontal', 12); d.addGuide('vertical', 20); d.removeGuide(0);
         d.addArtboard('Square', 0, 0, 32, 32); d.removeArtboard('Square');`,
      );
      if (r.doc.guides?.length !== 1 || r.doc.guides[0]?.orientation !== 'vertical')
        throw new Error('guide lifecycle wrong');
      if ((r.doc.artboards?.length ?? 0) !== 0) throw new Error('artboard not removed');
      return 'guide/artboard add+remove applied';
    },
  },
  {
    id: 'history-comps',
    label: 'History states & layer comps',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const d = app.activeDocument;
         console.log(d.historyStates.map(h=>h.label).join(','), d.layerComps.map(c=>c.name).join(','));`,
      );
      if (!r.log[0]?.includes('Open') || !r.log[0]?.includes('Default'))
        throw new Error('history/comp read failed');
      return r.log[0]!;
    },
  },
  {
    id: 'metadata',
    label: 'Metadata',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `app.activeDocument.setMetadata({ copyright: '© Patrik', description: 'probe' });
         console.log(JSON.stringify(app.activeDocument.metadata));`,
      );
      if (r.doc.metadata?.copyright !== '© Patrik') throw new Error('metadata write failed');
      return 'metadata merge-write persisted';
    },
  },
  {
    id: 'events',
    label: 'Events & script-events manager',
    run: async () => {
      const bindings = [
        { id: 'b1', event: 'layerCreated', script: 'console.log(1)', enabled: true },
        { id: 'b2', event: 'layerCreated', script: 'console.log(2)', enabled: false },
        { id: 'b3', event: 'saveDocument', actionId: 'a1', enabled: true },
      ];
      const matched = bindingsForEvent(bindings, 'layerCreated');
      if (matched.length !== 1 || matched[0]?.id !== 'b1')
        throw new Error('event binding resolution wrong');
      return `${SCRIPT_EVENTS.length} events; enabled binding resolves, disabled skipped`;
    },
  },
  {
    id: 'plugins',
    label: 'Plugin kinds, permissions & lifecycle',
    run: async (doc) => {
      const manifest = {
        id: 'probe-filter',
        name: 'Probe Filter',
        version: '1.0.0',
        kind: 'filter',
        apiVersion: '1.0.0',
        permissions: ['document.read', 'document.write'],
        steps: [{ kind: 'adjust', invert: true }],
      };
      const { plugin, errors } = validatePluginManifest(manifest);
      if (!plugin) throw new Error(`manifest rejected: ${errors.join('; ')}`);
      let list = pluginLifecycle([], { op: 'install', plugin }).plugins;
      list = pluginLifecycle(list, {
        op: 'update',
        plugin: { ...plugin, version: '1.1.0' },
      }).plugins;
      list = pluginLifecycle(list, { op: 'disable', pluginId: plugin.id }).plugins;
      const disabled = await runPlugin(doc, list[0]!);
      if (disabled.ok) throw new Error('disabled plugin ran');
      list = pluginLifecycle(list, { op: 'enable', pluginId: plugin.id }).plugins;
      const ran = await runPlugin(doc, list[0]!);
      if (!ran.ok) throw new Error(`plugin run failed: ${ran.error}`);
      const denied = await runPlugin(doc, { ...plugin, permissions: ['document.read'] });
      if (denied.ok || !denied.error?.includes('document.write'))
        throw new Error('permission denial missing');
      const crashed = await runPlugin(doc, {
        ...plugin,
        steps: [{ kind: 'renameLayer', layerName: 'nope', newName: 'x' }],
      });
      if (crashed.ok || crashed.doc !== doc)
        throw new Error('crash isolation failed (document mutated)');
      list = pluginLifecycle(list, { op: 'remove', pluginId: plugin.id }).plugins;
      if (list.length !== 0) throw new Error('remove failed');
      return 'install/update/disable/enable/run/permission-denial/crash-isolation/remove';
    },
  },
  {
    id: 'generator-droplet',
    label: 'Generator & droplet API',
    run: async (doc) => {
      const name = batchFileName(
        { template: '{name}-{serial}-{width}x{height}', startSerial: 7 },
        { name: doc.name, index: 0, width: doc.width, height: doc.height, format: 'png' },
      );
      if (!name.includes('scripting-fixture') || !name.includes('64x48'))
        throw new Error(`generator naming wrong: ${name}`);
      const r = await runImageScript(doc, `app.batch('action-1', ['${doc.id}']);`);
      if (!r.operations.includes('batch')) throw new Error('batch request not recorded');
      return `asset name ${name}; batch request recorded for image.batchProcess`;
    },
  },
  {
    id: 'sandbox',
    label: 'Sandbox isolation',
    run: async (doc) => {
      for (const escapeAttempt of [
        `console.log(process.pid)`,
        `console.log(require('fs'))`,
        `console.log(this.constructor.constructor('return process')().pid)`,
      ]) {
        let refused = false;
        try {
          await runImageScript(doc, escapeAttempt);
        } catch {
          refused = true;
        }
        if (!refused) throw new Error(`sandbox escape succeeded: ${escapeAttempt}`);
      }
      return 'process/require/constructor escapes refused; no host objects reachable';
    },
  },
];

export async function verifyScriptApi(): Promise<{
  total: number;
  passed: number;
  failed: number;
  results: ScriptApiProbeResult[];
}> {
  const results: ScriptApiProbeResult[] = [];
  for (const probe of PROBES) {
    try {
      const evidence = await probe.run(await fixtureDocument());
      results.push({ id: probe.id, label: probe.label, pass: true, evidence });
    } catch (error) {
      results.push({
        id: probe.id,
        label: probe.label,
        pass: false,
        evidence: error instanceof Error ? error.message : String(error),
      });
    }
  }
  // Catalogue coverage: every area has a probe (sandbox is extra).
  for (const area of SCRIPT_API_AREAS)
    if (!results.some((r) => r.id === area.id))
      results.push({ id: area.id, label: area.label, pass: false, evidence: 'no probe' });
  return {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    results,
  };
}

export async function scriptApiProbe(id: string): Promise<ScriptApiProbeResult> {
  const probe = PROBES.find((p) => p.id === id);
  if (!probe) throw new Error(`Unknown script API probe: ${id}`);
  try {
    return {
      id,
      label: probe.label,
      pass: true,
      evidence: await probe.run(await fixtureDocument()),
    };
  } catch (error) {
    return {
      id,
      label: probe.label,
      pass: false,
      evidence: error instanceof Error ? error.message : String(error),
    };
  }
}
