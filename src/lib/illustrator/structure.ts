import { omitUndefined, type PartialUndefined } from '../omit-undefined';
import {
  type Artboard,
  type BoundsMode,
  defaultAppearance,
  defaultLayer,
  type LayerDef,
  newId,
  nodeBounds,
  translateNode,
  type VectorDocument,
  type VectorNode,
} from './model';

/**
 * Artboards + layers engine (parity §2/§13). Pure document transforms:
 * the panel, server procedures (auto-MCP) and tests all call these, so
 * canvas, export and agents cannot diverge. Coordinates are points.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export const MAX_ARTBOARDS = 1000;

/** Built-in artboard presets (points; screen presets are px = pt). */
export const ARTBOARD_PRESETS: [
  { name: string; width: number; height: number },
  ...{ name: string; width: number; height: number }[],
] = [
  { name: 'A5', width: 420, height: 595 },
  { name: 'A4', width: 595, height: 842 },
  { name: 'A3', width: 842, height: 1191 },
  { name: 'Letter', width: 612, height: 792 },
  { name: 'Legal', width: 612, height: 1008 },
  { name: 'Tabloid', width: 792, height: 1224 },
  { name: 'HD 1080p', width: 1920, height: 1080 },
  { name: 'HD 720p', width: 1280, height: 720 },
  { name: 'iPhone', width: 390, height: 844 },
  { name: 'iPhone Max', width: 430, height: 932 },
  { name: 'iPad', width: 820, height: 1180 },
  { name: 'Square', width: 1080, height: 1080 },
];
export const allArtboardPresets = (doc: VectorDocument) => [
  ...ARTBOARD_PRESETS,
  ...doc.artboardPresets.map(({ name, width, height }) => ({ name, width, height })),
];

const cloneDoc = (doc: VectorDocument): VectorDocument => structuredClone(doc);
export function cloneNodeWithNewIds(node: VectorNode): VectorNode {
  const copy = structuredClone(node);
  const reid = (n: VectorNode): VectorNode => {
    n.id = newId(n.kind);
    if (n.kind === 'group') {
      n.children = n.children.map(reid);
      if (n.opacityMask) n.opacityMask.nodes = n.opacityMask.nodes.map(reid);
    }
    return n;
  };
  return reid(copy);
}
export function boundsOf(nodes: VectorNode[], mode: BoundsMode = 'geometric'): Rect | null {
  const visible = nodes.filter((n) => n.visible);
  if (visible.length === 0) return null;
  const boxes = visible.map((n) => nodeBounds(n, mode)).filter((b) => b.width > 0 || b.height > 0);
  if (boxes.length === 0) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const round3 = (v: number) => Math.round(v * 1000) / 1000;
  return {
    x: round3(x),
    y: round3(y),
    width: round3(Math.max(...boxes.map((b) => b.x + b.width)) - x),
    height: round3(Math.max(...boxes.map((b) => b.y + b.height)) - y),
  };
}
/** Top-level nodes whose centre lies on the board (its artwork). */
export function nodesOnArtboard(doc: VectorDocument, board: Artboard): VectorNode[] {
  return doc.nodes.filter((node) => {
    const b = nodeBounds(node);
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    return (
      cx >= board.x && cx <= board.x + board.width && cy >= board.y && cy <= board.y + board.height
    );
  });
}
export const activeArtboard = (doc: VectorDocument): Artboard =>
  doc.artboards.find((b) => b.id === doc.activeArtboardId) ??
  doc.artboards[0] ?? {
    id: doc.activeArtboardId,
    name: 'Artboard 1',
    x: 0,
    y: 0,
    width: 800,
    height: 600,
  };

/** Create by drag rect or preset click (placed right of existing boards). */
export function createArtboard(
  doc: VectorDocument,
  spec: { rect?: Rect | undefined; preset?: string | undefined; name?: string | undefined },
): VectorDocument {
  if (doc.artboards.length >= MAX_ARTBOARDS) return doc;
  const preset = allArtboardPresets(doc).find((p) => p.name === spec.preset);
  const next = cloneDoc(doc);
  const gap = 40;
  const rect: Rect = spec.rect
    ? {
        x: Math.min(spec.rect.x, spec.rect.x + spec.rect.width),
        y: Math.min(spec.rect.y, spec.rect.y + spec.rect.height),
        width: Math.max(1, Math.abs(spec.rect.width)),
        height: Math.max(1, Math.abs(spec.rect.height)),
      }
    : {
        x: Math.max(...next.artboards.map((b) => b.x + b.width)) + gap,
        y: next.artboards[0]?.y ?? 0,
        width: preset?.width ?? 800,
        height: preset?.height ?? 600,
      };
  const board: Artboard = {
    id: newId('artboard'),
    ...rect,
    name: spec.name ?? `Artboard ${next.artboards.length + 1}`,
    preset: spec.preset,
  };
  next.artboards.push(board);
  next.activeArtboardId = board.id;
  return next;
}
export function duplicateArtboard(
  doc: VectorDocument,
  id: string,
  options: {
    copyArtwork?: boolean | undefined;
    offset?: { x: number; y: number } | undefined;
  } = {},
): VectorDocument {
  const board = doc.artboards.find((b) => b.id === id);
  if (!board || doc.artboards.length >= MAX_ARTBOARDS) return doc;
  const offset = options.offset ?? { x: board.width + 40, y: 0 };
  const next = cloneDoc(doc);
  const copy: Artboard = {
    ...structuredClone(board),
    id: newId('artboard'),
    name: `${board.name} copy`,
    x: board.x + offset.x,
    y: board.y + offset.y,
  };
  next.artboards.splice(next.artboards.findIndex((b) => b.id === id) + 1, 0, copy);
  if (options.copyArtwork) {
    for (const node of nodesOnArtboard(doc, board)) {
      next.nodes.push(translateNode(cloneNodeWithNewIds(node), offset.x, offset.y));
    }
  }
  next.activeArtboardId = copy.id;
  return next;
}
export function deleteArtboard(
  doc: VectorDocument,
  id: string,
  options: { deleteArtwork?: boolean } = {},
): VectorDocument {
  if (doc.artboards.length <= 1) return doc;
  const board = doc.artboards.find((b) => b.id === id);
  if (!board) return doc;
  const next = cloneDoc(doc);
  if (options.deleteArtwork) {
    const doomed = new Set(nodesOnArtboard(doc, board).map((n) => n.id));
    next.nodes = next.nodes.filter((n) => !doomed.has(n.id));
  }
  next.artboards = next.artboards.filter((b) => b.id !== id);
  if (next.activeArtboardId === id)
    next.activeArtboardId = next.artboards[0]?.id ?? next.activeArtboardId;
  return next;
}
/** Options-dialog edit: reference point 0..8 (reading order) stays fixed. */
export function updateArtboard(
  doc: VectorDocument,
  id: string,
  patch: PartialUndefined<Artboard> & {
    referencePoint?: number | undefined;
    constrainProportions?: boolean | undefined;
  },
): VectorDocument {
  const next = cloneDoc(doc);
  const board = next.artboards.find((b) => b.id === id);
  if (!board) return doc;
  const { referencePoint = 0, constrainProportions, ...fields } = patch;
  const old = { ...board };
  Object.assign(board, omitUndefined(fields));
  board.width = Math.max(1, board.width);
  board.height = Math.max(1, board.height);
  if (constrainProportions && fields.width !== undefined && fields.height === undefined)
    board.height = Math.max(1, (board.width * old.height) / old.width);
  if (constrainProportions && fields.height !== undefined && fields.width === undefined)
    board.width = Math.max(1, (board.height * old.width) / old.height);
  if (fields.x === undefined)
    board.x = old.x + ((referencePoint % 3) / 2) * (old.width - board.width);
  if (fields.y === undefined)
    board.y = old.y + (Math.floor(referencePoint / 3) / 2) * (old.height - board.height);
  return next;
}
export function moveArtboard(
  doc: VectorDocument,
  id: string,
  dx: number,
  dy: number,
  moveArtwork: boolean,
): VectorDocument {
  const board = doc.artboards.find((b) => b.id === id);
  if (!board) return doc;
  const artwork = moveArtwork ? new Set(nodesOnArtboard(doc, board).map((n) => n.id)) : new Set();
  const next = cloneDoc(doc);
  const moved = next.artboards.find((b) => b.id === id) as Artboard;
  moved.x += dx;
  moved.y += dy;
  next.nodes = next.nodes.map((n) => (artwork.has(n.id) ? translateNode(n, dx, dy) : n));
  return next;
}
export function reorderArtboard(doc: VectorDocument, id: string, toIndex: number): VectorDocument {
  const next = cloneDoc(doc);
  const from = next.artboards.findIndex((b) => b.id === id);
  if (from < 0) return doc;
  const [board] = next.artboards.splice(from, 1);
  if (!board) return doc;
  next.artboards.splice(Math.max(0, Math.min(next.artboards.length, toIndex)), 0, board);
  return next;
}
/** Rearrange All: grid by row/column with spacing; artwork follows. */
export function rearrangeArtboards(
  doc: VectorDocument,
  options: {
    layout?: 'row' | 'column' | undefined;
    columns?: number | undefined;
    spacing?: number | undefined;
    moveArtwork?: boolean | undefined;
  } = {},
): VectorDocument {
  const spacing = options.spacing ?? 40;
  const columns =
    options.layout === 'column'
      ? Math.max(1, Math.ceil(doc.artboards.length / (options.columns ?? 1)))
      : Math.max(1, options.columns ?? Math.ceil(Math.sqrt(doc.artboards.length)));
  const cellW = Math.max(...doc.artboards.map((b) => b.width)) + spacing;
  const cellH = Math.max(...doc.artboards.map((b) => b.height)) + spacing;
  let next = cloneDoc(doc);
  const origin = { x: doc.artboards[0]?.x ?? 0, y: doc.artboards[0]?.y ?? 0 };
  doc.artboards.forEach((board, index) => {
    const target = {
      x: origin.x + (index % columns) * cellW,
      y: origin.y + Math.floor(index / columns) * cellH,
    };
    next = moveArtboard(
      next,
      board.id,
      target.x - board.x,
      target.y - board.y,
      options.moveArtwork ?? true,
    );
  });
  return next;
}
export function fitArtboardToArtwork(
  doc: VectorDocument,
  id: string,
  selectionIds?: string[],
): VectorDocument {
  const nodes = selectionIds?.length
    ? doc.nodes.filter((n) => selectionIds.includes(n.id))
    : nodesOnArtboard(
        doc,
        doc.artboards.find((b) => b.id === id) ??
          doc.artboards[0] ?? { id, name: 'Artboard 1', x: 0, y: 0, width: 800, height: 600 },
      );
  const bounds = boundsOf(nodes);
  if (!bounds) return doc;
  return updateArtboard(doc, id, bounds);
}
export function convertRectangleToArtboard(doc: VectorDocument, nodeId: string): VectorDocument {
  const node = doc.nodes.find((n) => n.id === nodeId && n.kind === 'shape' && n.shape === 'rect');
  if (node?.kind !== 'shape' || doc.artboards.length >= MAX_ARTBOARDS) return doc;
  const next = cloneDoc(doc);
  next.nodes = next.nodes.filter((n) => n.id !== nodeId);
  const board: Artboard = {
    id: newId('artboard'),
    name: node.name,
    x: node.x,
    y: node.y,
    width: Math.abs(node.width),
    height: Math.abs(node.height),
  };
  next.artboards.push(board);
  next.activeArtboardId = board.id;
  return next;
}
/** Release: every board becomes a rectangle node; one canvas board remains. */
export function releaseArtboardsToRectangles(doc: VectorDocument): VectorDocument {
  const next = cloneDoc(doc);
  for (const board of doc.artboards) {
    next.nodes.push({
      kind: 'shape',
      id: newId('shape'),
      name: board.name,
      shape: 'rect',
      x: board.x,
      y: board.y,
      width: board.width,
      height: board.height,
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
      layerId: next.activeLayerId,
    });
  }
  const bounds = boundsOf(next.nodes) ?? { x: 0, y: 0, width: 800, height: 600 };
  const remainingBoard = { id: newId('artboard'), name: 'Artboard 1', ...bounds };
  next.artboards = [remainingBoard];
  next.activeArtboardId = remainingBoard.id;
  return next;
}
/** Range syntax: "all", "1", "1-3", "1,3", "1, 3-5" (1-based). */
export function parseArtboardRange(text: string, count: number): number[] {
  const trimmed = text.trim().toLowerCase();
  if (!trimmed || trimmed === 'all') return Array.from({ length: count }, (_, i) => i);
  const result = new Set<number>();
  for (const part of trimmed.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) continue;
    const from = Number(match[1]);
    const to = match[2] ? Number(match[2]) : from;
    for (let n = Math.min(from, to); n <= Math.max(from, to); n++)
      if (n >= 1 && n <= count) result.add(n - 1);
  }
  return [...result].sort((a, b) => a - b);
}
export function pasteOnAllArtboards(doc: VectorDocument, nodeIds: string[]): VectorDocument {
  const source = activeArtboard(doc);
  const nodes = doc.nodes.filter((n) => nodeIds.includes(n.id));
  if (nodes.length === 0) return doc;
  const next = cloneDoc(doc);
  for (const board of doc.artboards) {
    if (board.id === source.id) continue;
    for (const node of nodes)
      next.nodes.push(
        translateNode(cloneNodeWithNewIds(node), board.x - source.x, board.y - source.y),
      );
  }
  return next;
}
/** Snap a moving board's edges to other boards, guides and grid. */
export function snapArtboard(
  board: Rect,
  others: Rect[],
  options: {
    guides?: { orientation: 'horizontal' | 'vertical'; position: number }[];
    grid?: number | undefined;
    threshold?: number | undefined;
  } = {},
): Rect {
  const threshold = options.threshold ?? 6;
  const xs = others.flatMap((o) => [o.x, o.x + o.width]);
  const ys = others.flatMap((o) => [o.y, o.y + o.height]);
  for (const guide of options.guides ?? [])
    (guide.orientation === 'vertical' ? xs : ys).push(guide.position);
  const snap = (value: number, size: number, targets: number[]) => {
    let best = value;
    let bestDelta = threshold + 1;
    for (const target of targets)
      for (const edge of [value, value + size]) {
        const delta = Math.abs(target - edge);
        if (delta < bestDelta) {
          bestDelta = delta;
          best = value + (target - edge);
        }
      }
    if (options.grid && options.grid > 0) {
      const gridded = Math.round(value / options.grid) * options.grid;
      if (Math.abs(gridded - value) < bestDelta) best = gridded;
    }
    return best;
  };
  return { ...board, x: snap(board.x, board.width, xs), y: snap(board.y, board.height, ys) };
}
export function navigateArtboard(
  doc: VectorDocument,
  direction: 'first' | 'prev' | 'next' | 'last',
): VectorDocument {
  const index = doc.artboards.findIndex((b) => b.id === doc.activeArtboardId);
  const target =
    direction === 'first'
      ? 0
      : direction === 'last'
        ? doc.artboards.length - 1
        : Math.max(0, Math.min(doc.artboards.length - 1, index + (direction === 'next' ? 1 : -1)));
  return { ...doc, activeArtboardId: doc.artboards[target]?.id ?? doc.activeArtboardId };
}
/** View transform fitting a rect (one board / all boards) in a viewport. */
export function zoomToFit(
  rect: Rect,
  viewport: { width: number; height: number },
  padding = 40,
): { scale: number; offsetX: number; offsetY: number } {
  const scale = Math.min(
    64,
    Math.max(
      0.01,
      Math.min(
        (viewport.width - padding * 2) / Math.max(1, rect.width),
        (viewport.height - padding * 2) / Math.max(1, rect.height),
      ),
    ),
  );
  return {
    scale,
    offsetX: (viewport.width - rect.width * scale) / 2 - rect.x * scale,
    offsetY: (viewport.height - rect.height * scale) / 2 - rect.y * scale,
  };
}
export const allArtboardsBounds = (doc: VectorDocument): Rect => ({
  x: Math.min(...doc.artboards.map((b) => b.x)),
  y: Math.min(...doc.artboards.map((b) => b.y)),
  width:
    Math.max(...doc.artboards.map((b) => b.x + b.width)) -
    Math.min(...doc.artboards.map((b) => b.x)),
  height:
    Math.max(...doc.artboards.map((b) => b.y + b.height)) -
    Math.min(...doc.artboards.map((b) => b.y)),
});
/** Boards intersecting the visible canvas rect (virtualised rendering). */
export const visibleArtboards = (doc: VectorDocument, view: Rect): Artboard[] =>
  doc.artboards.filter(
    (b) =>
      b.x < view.x + view.width &&
      b.x + b.width > view.x &&
      b.y < view.y + view.height &&
      b.y + b.height > view.y,
  );
/** Trim/bleed/slug/video-safe rects + centre/cross-hair lines for a board. */
export function artboardGuides(doc: VectorDocument, board: Artboard) {
  const bleed =
    board.bleed ?? Math.max(doc.bleed.top, doc.bleed.right, doc.bleed.bottom, doc.bleed.left);
  const slug = board.slug ?? 0;
  const inset = (amount: number): Rect => ({
    x: board.x - amount,
    y: board.y - amount,
    width: board.width + amount * 2,
    height: board.height + amount * 2,
  });
  const safe = (fraction: number): Rect => ({
    x: board.x + (board.width * (1 - fraction)) / 2,
    y: board.y + (board.height * (1 - fraction)) / 2,
    width: board.width * fraction,
    height: board.height * fraction,
  });
  return {
    trim: { x: board.x, y: board.y, width: board.width, height: board.height },
    bleed: inset(bleed),
    slug: inset(bleed + slug),
    actionSafe: safe(0.93),
    titleSafe: safe(0.9),
    center: { x: board.x + board.width / 2, y: board.y + board.height / 2 },
  };
}

// ---------------------------------------------------------------- layers
export const layerById = (doc: VectorDocument, id?: string): LayerDef | undefined =>
  doc.layers.find((l) => l.id === id);
export const layerNodes = (doc: VectorDocument, layerId: string): VectorNode[] =>
  doc.nodes.filter((n) => (n.layerId ?? doc.activeLayerId) === layerId);
/** Ancestor chain state: hidden/locked/template ancestors govern children. */
export function effectiveLayerState(doc: VectorDocument, layerId?: string) {
  let layer = layerById(doc, layerId) ?? doc.layers[0];
  let visible = true;
  let locked = false;
  let template = false;
  let print = true;
  let outline = doc.viewPrefs.outlinePreview;
  const seen = new Set<string>();
  while (layer && !seen.has(layer.id)) {
    seen.add(layer.id);
    visible = visible && layer.visible && layer.preview;
    locked = locked || layer.locked || layer.template;
    template = template || layer.template;
    print = print && layer.print && !layer.template;
    outline = outline || layer.outline;
    layer = layer.parentId ? (layerById(doc, layer.parentId) as LayerDef) : (undefined as never);
  }
  const own = layerById(doc, layerId) ?? doc.layers[0];
  return {
    visible,
    locked,
    template,
    print,
    outline,
    color: own?.color ?? '#4f8ff7',
    dimImages: own?.dimImages ?? 50,
  };
}
export interface LayerTreeRow {
  layer: LayerDef;
  depth: number;
  nodeCount: number;
  selectedCount: number;
}
export function layerTree(doc: VectorDocument, selectedIds: string[] = []): LayerTreeRow[] {
  const rows: LayerTreeRow[] = [];
  const walk = (parentId: string | undefined, depth: number) => {
    for (const layer of doc.layers.filter((l) => l.parentId === parentId)) {
      const nodes = layerNodes(doc, layer.id);
      rows.push({
        layer,
        depth,
        nodeCount: nodes.length,
        selectedCount: nodes.filter((n) => selectedIds.includes(n.id)).length,
      });
      walk(layer.id, depth + 1);
    }
  };
  walk(undefined, 0);
  return rows;
}
const LAYER_COLORS: [string, ...string[]] = [
  '#4f8ff7',
  '#e03131',
  '#2f9e44',
  '#f08c00',
  '#7048e8',
  '#e64980',
  '#0ca678',
];
export function createLayer(
  doc: VectorDocument,
  options: {
    name?: string | undefined;
    parentId?: string | undefined;
    template?: boolean | undefined;
  } = {},
): VectorDocument {
  const next = cloneDoc(doc);
  const layer = defaultLayer(
    newId('layer'),
    options.name ?? `${options.parentId ? 'Sublayer' : 'Layer'} ${next.layers.length + 1}`,
  );
  layer.parentId = options.parentId;
  layer.color = LAYER_COLORS[next.layers.length % LAYER_COLORS.length] ?? LAYER_COLORS[0];
  if (options.template) {
    layer.template = true;
    layer.locked = true;
    layer.print = false;
  }
  const parentIndex = options.parentId
    ? next.layers.findIndex((l) => l.id === options.parentId)
    : -1;
  next.layers.splice(parentIndex + 1, 0, layer);
  next.activeLayerId = layer.id;
  return next;
}
export function updateLayer(
  doc: VectorDocument,
  id: string,
  patch: PartialUndefined<LayerDef>,
): VectorDocument {
  const next = cloneDoc(doc);
  const layer = next.layers.find((l) => l.id === id);
  if (!layer) return doc;
  Object.assign(layer, omitUndefined(patch));
  layer.dimImages = Math.max(0, Math.min(100, layer.dimImages));
  if (layer.template) layer.print = false;
  return next;
}
export function duplicateLayer(doc: VectorDocument, id: string): VectorDocument {
  const source = layerById(doc, id);
  if (!source) return doc;
  const next = cloneDoc(doc);
  const copy: LayerDef = {
    ...structuredClone(source),
    id: newId('layer'),
    name: `${source.name} copy`,
  };
  next.layers.splice(next.layers.findIndex((l) => l.id === id) + 1, 0, copy);
  for (const node of layerNodes(doc, id)) {
    const cloned = cloneNodeWithNewIds(node);
    cloned.layerId = copy.id;
    next.nodes.push(cloned);
  }
  next.activeLayerId = copy.id;
  return next;
}
export function deleteLayer(
  doc: VectorDocument,
  id: string,
  options: { deleteArtwork?: boolean } = {},
): VectorDocument {
  if (doc.layers.length <= 1) return doc;
  const next = cloneDoc(doc);
  const doomed = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const layer of next.layers)
      if (layer.parentId && doomed.has(layer.parentId) && !doomed.has(layer.id)) {
        doomed.add(layer.id);
        grew = true;
      }
  }
  if (next.layers.every((l) => doomed.has(l.id))) return doc;
  next.layers = next.layers.filter((l) => !doomed.has(l.id));
  const fallback = next.layers[0]?.id ?? next.activeLayerId;
  next.nodes = options.deleteArtwork
    ? next.nodes.filter((n) => !doomed.has(n.layerId ?? ''))
    : next.nodes.map((n) => (doomed.has(n.layerId ?? '') ? { ...n, layerId: fallback } : n));
  if (doomed.has(next.activeLayerId)) next.activeLayerId = fallback;
  return next;
}
/** Merge selected layers into the topmost selected; flatten = merge all. */
export function mergeLayers(doc: VectorDocument, ids: string[]): VectorDocument {
  const selected = doc.layers.filter((l) => ids.includes(l.id));
  if (selected.length < 2) return doc;
  const target = selected[0];
  if (!target) return doc;
  const next = cloneDoc(doc);
  const doomed = new Set(selected.slice(1).map((l) => l.id));
  next.nodes = next.nodes.map((n) =>
    doomed.has(n.layerId ?? '') ? { ...n, layerId: target.id } : n,
  );
  next.layers = next.layers.filter((l) => !doomed.has(l.id));
  next.activeLayerId = target.id;
  return next;
}
export const flattenArtwork = (doc: VectorDocument): VectorDocument =>
  mergeLayers(
    doc,
    doc.layers.map((l) => l.id),
  );
/** Alt-click eye / lock: isolate one layer, restore by toggling again. */
export function isolateLayerVisibility(doc: VectorDocument, id: string): VectorDocument {
  const othersVisible = doc.layers.some((l) => l.id !== id && l.visible);
  const next = cloneDoc(doc);
  for (const layer of next.layers) layer.visible = othersVisible ? layer.id === id : true;
  return next;
}
export function lockOtherLayers(doc: VectorDocument, id: string): VectorDocument {
  const othersUnlocked = doc.layers.some((l) => l.id !== id && !l.locked);
  const next = cloneDoc(doc);
  for (const layer of next.layers)
    if (layer.id !== id) layer.locked = othersUnlocked ? true : layer.template;
  return next;
}
export function collectInNewLayer(doc: VectorDocument, nodeIds: string[]): VectorDocument {
  if (nodeIds.length === 0) return doc;
  const withLayer = createLayer(doc, { name: 'Collected artwork' });
  return sendToLayer(withLayer, nodeIds, withLayer.activeLayerId);
}
export function sendToLayer(
  doc: VectorDocument,
  nodeIds: string[],
  layerId: string,
): VectorDocument {
  if (!layerById(doc, layerId)) return doc;
  const next = cloneDoc(doc);
  next.nodes = next.nodes.map((n) => (nodeIds.includes(n.id) ? { ...n, layerId } : n));
  next.activeLayerId = layerId;
  return next;
}
/**
 * Release to Layers: sequence = one object per sublayer; build = each
 * sublayer cumulatively adds one object (animation build-up export).
 */
export function releaseToLayers(
  doc: VectorDocument,
  layerId: string,
  mode: 'sequence' | 'build' = 'sequence',
): VectorDocument {
  const nodes = layerNodes(doc, layerId);
  if (nodes.length === 0) return doc;
  let next = cloneDoc(doc);
  const created: string[] = [];
  nodes.forEach((node, index) => {
    next = createLayer(next, { name: node.name, parentId: layerId });
    created.push(next.activeLayerId);
    if (mode === 'sequence') {
      next = sendToLayer(next, [node.id], next.activeLayerId);
    } else {
      for (const earlier of nodes.slice(0, index + 1)) {
        const copy = cloneNodeWithNewIds(earlier);
        copy.layerId = next.activeLayerId;
        next.nodes.push(copy);
      }
    }
  });
  if (mode === 'build') next.nodes = next.nodes.filter((n) => n.layerId !== layerId);
  next.activeLayerId = created[0] ?? layerId;
  return next;
}
export function arrangeNode(
  doc: VectorDocument,
  nodeId: string,
  direction: 'front' | 'forward' | 'backward' | 'back',
): VectorDocument {
  const next = cloneDoc(doc);
  const index = next.nodes.findIndex((n) => n.id === nodeId);
  if (index < 0) return doc;
  const [node] = next.nodes.splice(index, 1);
  if (!node) return doc;
  const target =
    direction === 'front'
      ? next.nodes.length
      : direction === 'back'
        ? 0
        : Math.max(0, Math.min(next.nodes.length, index + (direction === 'forward' ? 1 : -1)));
  next.nodes.splice(target, 0, node);
  return next;
}
export function groupNodes(doc: VectorDocument, nodeIds: string[]): VectorDocument {
  const members = doc.nodes.filter((n) => nodeIds.includes(n.id));
  if (members.length < 2) return doc;
  const next = cloneDoc(doc);
  next.nodes = next.nodes.filter((n) => !nodeIds.includes(n.id));
  next.nodes.push({
    kind: 'group',
    id: newId('group'),
    name: 'Group',
    children: structuredClone(members),
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
    layerId: members[0]?.layerId ?? next.activeLayerId,
  });
  return next;
}
export function ungroupNode(doc: VectorDocument, nodeId: string): VectorDocument {
  const group = doc.nodes.find((n) => n.id === nodeId && n.kind === 'group');
  if (group?.kind !== 'group') return doc;
  const next = cloneDoc(doc);
  const index = next.nodes.findIndex((n) => n.id === nodeId);
  const children = structuredClone(group.children).map((child) => ({
    ...child,
    layerId: group.layerId ?? next.activeLayerId,
  }));
  next.nodes.splice(index, 1, ...children);
  return next;
}
export function lockAllAbove(doc: VectorDocument, nodeId: string): VectorDocument {
  const index = doc.nodes.findIndex((n) => n.id === nodeId);
  if (index < 0) return doc;
  const next = cloneDoc(doc);
  next.nodes = next.nodes.map((n, i) => (i > index ? { ...n, locked: true } : n));
  return next;
}
export function searchLayers(doc: VectorDocument, query: string, kind?: string) {
  const needle = query.trim().toLowerCase();
  return layerTree(doc).filter(
    (row) =>
      (!needle || row.layer.name.toLowerCase().includes(needle)) &&
      (!kind || layerNodes(doc, row.layer.id).some((n) => n.kind === kind)),
  );
}
export function captureLayerComp(doc: VectorDocument, name: string): VectorDocument {
  const next = cloneDoc(doc);
  next.layerComps.push({
    id: newId('comp'),
    name,
    visibility: Object.fromEntries(next.layers.map((l) => [l.id, l.visible])),
    nodeVisibility: Object.fromEntries(next.nodes.map((n) => [n.id, n.visible])),
  });
  return next;
}
export function applyLayerComp(doc: VectorDocument, compId: string): VectorDocument {
  const comp = doc.layerComps.find((c) => c.id === compId);
  if (!comp) return doc;
  const next = cloneDoc(doc);
  for (const layer of next.layers) {
    const visible = comp.visibility[layer.id];
    if (visible !== undefined) layer.visible = visible;
  }
  next.nodes = next.nodes.map((n) => {
    const visible = comp.nodeVisibility[n.id];
    return visible === undefined ? n : { ...n, visible };
  });
  return next;
}
/**
 * Paste artwork (copy between documents): with Paste Remembers Layers,
 * source layers are matched by name (created when missing); otherwise
 * everything lands on the active layer. Returns pasted node ids too.
 */
export function pasteNodes(
  doc: VectorDocument,
  nodes: VectorNode[],
  sourceLayers: LayerDef[] = [],
): { document: VectorDocument; nodeIds: string[] } {
  let next = cloneDoc(doc);
  const layerMap = new Map<string, string>();
  if (next.pasteRemembersLayers) {
    for (const source of sourceLayers) {
      const existing = next.layers.find((l) => l.name === source.name);
      if (existing) layerMap.set(source.id, existing.id);
      else {
        next = createLayer(next, { name: source.name, template: source.template });
        layerMap.set(source.id, next.activeLayerId);
      }
    }
  }
  const nodeIds: string[] = [];
  for (const node of nodes) {
    const copy = cloneNodeWithNewIds(node);
    copy.layerId = (node.layerId ? layerMap.get(node.layerId) : undefined) ?? next.activeLayerId;
    nodeIds.push(copy.id);
    next.nodes.push(copy);
  }
  return { document: next, nodeIds };
}
/** Target-circle state: targeted layer + whether it carries appearance. */
export function layerTargetState(doc: VectorDocument, layerId: string) {
  const layer = layerById(doc, layerId);
  return {
    targeted: doc.activeLayerId === layerId,
    hasAppearance: Boolean(
      layer?.appearance &&
        (layer.appearance.items.length > 0 ||
          (layer.appearance.effects?.length ?? 0) > 0 ||
          layer.appearance.opacity < 1),
    ),
    nodeCount: layerNodes(doc, layerId).length,
  };
}
