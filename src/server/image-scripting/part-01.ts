import sharp from 'sharp';
import { fillLayer, type ImageDocument, type ImageLayer, selectionMask } from '../image-core';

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

export type ScriptOp = { kind: string; [key: string]: unknown };

export const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
};
export const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');

export async function layerBounds(layer: ImageLayer, doc: ImageDocument) {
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

export const COMPONENT_CHANNELS: Record<string, string[]> = {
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

export const BOOTSTRAP = `
export const __ops = [];
export const __log = [];
export const console = { log: (...a) => __log.push(a.map(String).join(' ')) };
export const __doc = __summary;
export const __op = (kind, fields) => __ops.push({ kind, ...(fields || {}) });
export function __layerObject(data) {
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
export function __selectionObject() {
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
export const __document = {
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
export const app = {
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

export function layerByName(doc: ImageDocument, name: unknown): ImageLayer {
  const layer = doc.layers.find((l) => l.name === name) ?? doc.layers[doc.layers.length - 1];
  if (!layer) throw new Error(`Layer not found: ${String(name)}`);
  return layer;
}

export function parseColor(value: unknown): { r: number; g: number; b: number } {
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

export async function paintSelection(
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

export function morphSelection(doc: ImageDocument, px: number): void {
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

export interface ApplyState {
  clipboard: { pngBase64: string; x: number; y: number } | null;
}
