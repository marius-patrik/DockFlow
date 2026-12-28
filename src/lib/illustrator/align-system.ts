import {
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  translateNode,
  type VectorDocument,
  type VectorNode,
} from './model';

/**
 * Align panel depth (parity §13): align to selection / key object /
 * artboard, distribute objects or spacing, pixel-grid snapping and
 * glyph-bounds alignment. Pure document transforms; locked nodes
 * never move and act as fixed anchors when distributing.
 */

export type AlignMode = 'left' | 'centre-x' | 'right' | 'top' | 'centre-y' | 'bottom';
export type AlignTarget = 'selection' | 'key-object' | 'artboard';
export type AlignBounds = 'geometric' | 'preview' | 'glyph';
export type DistributeAxis = 'horizontal' | 'vertical';
export type DistributeBy = 'centres' | 'edges';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AlignOptions {
  target?: AlignTarget | undefined;
  keyNodeId?: string | undefined;
  artboardId?: string | undefined;
  bounds?: AlignBounds | undefined;
  pixelGrid?: boolean | undefined;
}

export interface DistributeOptions extends AlignOptions {
  by?: DistributeBy | undefined;
  /** Fixed gap between facing edges; overrides even distribution. */
  spacing?: number | undefined;
}

const clean = (r: Rect): Rect => ({
  x: Math.round(r.x * 1e6) / 1e6,
  y: Math.round(r.y * 1e6) / 1e6,
  width: Math.round(r.width * 1e6) / 1e6,
  height: Math.round(r.height * 1e6) / 1e6,
});

/** Bounds used for alignment; glyph mode measures shaped text outlines. */
export function alignBounds(node: VectorNode, mode: AlignBounds = 'geometric'): Rect {
  return clean(rawAlignBounds(node, mode));
}

function rawAlignBounds(node: VectorNode, mode: AlignBounds): Rect {
  if (mode === 'preview') return nodeBounds(node, 'preview');
  if (mode === 'glyph' && node.kind === 'text') {
    const pts = nodeSubpaths(node).flatMap((sp) => flattenSubpath(sp, 12));
    if (pts.length > 0) {
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
    }
    // Unshaped text: estimate from the longest line at cap-height scale.
    const lines = node.text.split('\n');
    const longest = Math.max(0, ...lines.map((line) => line.length));
    return {
      x: node.x,
      y: node.y - node.fontSize * 0.72,
      width: longest * node.fontSize * 0.55,
      height: Math.max(1, lines.length) * node.fontSize,
    };
  }
  return nodeBounds(node);
}

const unionRect = (rects: Rect[]): Rect => {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    width: Math.max(...rects.map((r) => r.x + r.width)) - x,
    height: Math.max(...rects.map((r) => r.y + r.height)) - y,
  };
};

interface Entry {
  node: VectorNode;
  rect: Rect;
}

const entries = (doc: VectorDocument, nodeIds: string[], bounds: AlignBounds): Entry[] => {
  const wanted = new Set(nodeIds);
  return doc.nodes
    .filter((node) => wanted.has(node.id))
    .map((node) => ({ node, rect: alignBounds(node, bounds) }));
};

const referenceRect = (doc: VectorDocument, list: Entry[], options: AlignOptions): Rect | null => {
  if (list.length === 0) return null;
  if (options.target === 'artboard') {
    const board = doc.artboards.find((b) => b.id === options.artboardId) ?? doc.artboards[0];
    return board ? { x: board.x, y: board.y, width: board.width, height: board.height } : null;
  }
  if (options.target === 'key-object') {
    const key = list.find((e) => e.node.id === options.keyNodeId) ?? list[0];
    return key ? key.rect : null;
  }
  return unionRect(list.map((e) => e.rect));
};

const applyMoves = (
  doc: VectorDocument,
  moves: Map<string, { dx: number; dy: number }>,
): { document: VectorDocument; movedIds: string[] } => {
  const movedIds: string[] = [];
  const nodes = doc.nodes.map((node) => {
    const move = moves.get(node.id);
    if (!move) return node;
    const dx = Math.round(move.dx * 1e6) / 1e6;
    const dy = Math.round(move.dy * 1e6) / 1e6;
    if (node.locked || (dx === 0 && dy === 0)) return node;
    movedIds.push(node.id);
    return translateNode(node, dx, dy);
  });
  return { document: { ...doc, nodes }, movedIds };
};

const snapDelta = (rect: Rect, dx: number, dy: number, pixelGrid?: boolean) =>
  pixelGrid
    ? { dx: Math.round(rect.x + dx) - rect.x, dy: Math.round(rect.y + dy) - rect.y }
    : { dx, dy };

export function alignObjects(
  doc: VectorDocument,
  nodeIds: string[],
  mode: AlignMode,
  options: AlignOptions = {},
): { document: VectorDocument; movedIds: string[]; reference: Rect | null } {
  const list = entries(doc, nodeIds, options.bounds ?? 'geometric');
  const reference = referenceRect(doc, list, options);
  if (!reference || list.length === 0) return { document: doc, movedIds: [], reference };
  const moves = new Map<string, { dx: number; dy: number }>();
  for (const { node, rect } of list) {
    if (options.target === 'key-object' && node.id === options.keyNodeId) continue;
    const dx =
      mode === 'left'
        ? reference.x - rect.x
        : mode === 'right'
          ? reference.x + reference.width - (rect.x + rect.width)
          : mode === 'centre-x'
            ? reference.x + reference.width / 2 - (rect.x + rect.width / 2)
            : 0;
    const dy =
      mode === 'top'
        ? reference.y - rect.y
        : mode === 'bottom'
          ? reference.y + reference.height - (rect.y + rect.height)
          : mode === 'centre-y'
            ? reference.y + reference.height / 2 - (rect.y + rect.height / 2)
            : 0;
    moves.set(node.id, snapDelta(rect, dx, dy, options.pixelGrid));
  }
  return { ...applyMoves(doc, moves), reference };
}

export function distributeObjects(
  doc: VectorDocument,
  nodeIds: string[],
  axis: DistributeAxis,
  options: DistributeOptions = {},
): { document: VectorDocument; movedIds: string[]; gap: number | null } {
  const list = entries(doc, nodeIds, options.bounds ?? 'geometric');
  if (list.length < 2) return { document: doc, movedIds: [], gap: null };
  const horizontal = axis === 'horizontal';
  const start = (r: Rect) => (horizontal ? r.x : r.y);
  const size = (r: Rect) => (horizontal ? r.width : r.height);
  const ordered = [...list].sort((a, b) => start(a.rect) - start(b.rect));
  const moves = new Map<string, { dx: number; dy: number }>();
  const place = (entry: Entry, targetStart: number) => {
    const delta = targetStart - start(entry.rect);
    moves.set(
      entry.node.id,
      snapDelta(entry.rect, horizontal ? delta : 0, horizontal ? 0 : delta, options.pixelGrid),
    );
  };

  if (options.spacing !== undefined && Number.isFinite(options.spacing)) {
    // Fixed spacing: anchor at the key object (or first), lay out in order.
    const anchorIndex = Math.max(
      0,
      ordered.findIndex((e) => e.node.id === options.keyNodeId),
    );
    const anchor = ordered[anchorIndex];
    if (!anchor) return { document: doc, movedIds: [], gap: options.spacing };
    let cursor = start(anchor.rect) + size(anchor.rect);
    for (let i = anchorIndex + 1; i < ordered.length; i++) {
      const entry = ordered[i];
      if (!entry) continue;
      const target = cursor + options.spacing;
      place(entry, target);
      cursor = target + size(entry.rect);
    }
    cursor = start(anchor.rect);
    for (let i = anchorIndex - 1; i >= 0; i--) {
      const entry = ordered[i];
      if (!entry) continue;
      const target = cursor - options.spacing - size(entry.rect);
      place(entry, target);
      cursor = target;
    }
    return { ...applyMoves(doc, moves), gap: options.spacing };
  }

  const reference = options.target === 'artboard' ? referenceRect(doc, list, options) : null;
  const firstEntry = ordered[0];
  const lastEntry = ordered[ordered.length - 1];
  if (!firstEntry || !lastEntry) return { document: doc, movedIds: [], gap: null };
  const spanStart = reference ? start(reference) : start(firstEntry.rect);
  const spanEnd = reference
    ? start(reference) + size(reference)
    : start(lastEntry.rect) + size(lastEntry.rect);

  if ((options.by ?? 'edges') === 'centres') {
    const first = reference ? spanStart : start(firstEntry.rect) + size(firstEntry.rect) / 2;
    const last = reference ? spanEnd : start(lastEntry.rect) + size(lastEntry.rect) / 2;
    const step = ordered.length > 1 ? (last - first) / (ordered.length - 1) : 0;
    ordered.forEach((entry, i) => {
      if (!reference && (i === 0 || i === ordered.length - 1)) return;
      place(entry, first + step * i - size(entry.rect) / 2);
    });
    return { ...applyMoves(doc, moves), gap: step };
  }

  // Equal gaps between facing edges across the span.
  const totalSize = ordered.reduce((sum, e) => sum + size(e.rect), 0);
  const gap = (spanEnd - spanStart - totalSize) / (ordered.length - 1);
  let cursor = spanStart;
  for (const entry of ordered) {
    place(entry, cursor);
    cursor += size(entry.rect) + gap;
  }
  return { ...applyMoves(doc, moves), gap };
}

/** Round positions so geometric bounds land on whole points (pixel grid). */
export function snapToPixelGrid(
  doc: VectorDocument,
  nodeIds: string[],
): { document: VectorDocument; movedIds: string[] } {
  const moves = new Map<string, { dx: number; dy: number }>();
  for (const { node, rect } of entries(doc, nodeIds, 'geometric')) {
    moves.set(node.id, { dx: Math.round(rect.x) - rect.x, dy: Math.round(rect.y) - rect.y });
  }
  return applyMoves(doc, moves);
}

export function alignCatalogue() {
  return {
    modes: ['left', 'centre-x', 'right', 'top', 'centre-y', 'bottom'] as AlignMode[],
    targets: ['selection', 'key-object', 'artboard'] as AlignTarget[],
    bounds: ['geometric', 'preview', 'glyph'] as AlignBounds[],
    distributeBy: ['centres', 'edges'] as DistributeBy[],
    axes: ['horizontal', 'vertical'] as DistributeAxis[],
  };
}
