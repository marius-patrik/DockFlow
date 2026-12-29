import { paintBaseColor, proxyPaint } from './appearance';
import type { Rect } from './artboard-view';
import {
  type Appearance,
  type LayerDef,
  newId,
  nodeBounds,
  type Paint,
  type SavedSelection,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import { transformNode, translateMatrix } from './path-ops';
import { activeArtboard, boundsOf, cloneNodeWithNewIds, effectiveLayerState } from './structure';

/**
 * Selection & path-editing engine (parity §5). Pure functions shared by
 * the panel, the server procedures (auto-MCP) and tests: Select menu,
 * Same/Object criteria, Magic Wand, Lasso/marquee, group ascent, direct
 * selection anchors, saved selections, lock/hide, clipboard variants,
 * bounding-box + Transform-panel maths, smart snapping, hit testing with
 * the selection preferences, named-step history. Coordinates are points.
 */

export interface FlatNode {
  node: VectorNode;
  /** Ancestor group ids, outermost first (empty = top level). */
  ancestors: string[];
  /** Effective selectable state (own + ancestor + layer visible/locked). */
  selectable: boolean;
}

/** Every node in paint order with ancestry + effective selectable state. */
export function flattenNodes(doc: VectorDocument): FlatNode[] {
  const out: FlatNode[] = [];
  const walk = (nodes: VectorNode[], ancestors: string[], parentOk: boolean) => {
    for (const node of nodes) {
      const layer = ancestors.length === 0 ? effectiveLayerState(doc, node.layerId) : null;
      const selectable =
        parentOk && node.visible && !node.locked && (!layer || (layer.visible && !layer.locked));
      out.push({ node, ancestors, selectable });
      if (node.kind === 'group') walk(node.children, [...ancestors, node.id], selectable);
    }
  };
  walk(doc.nodes, [], true);
  return out;
}

export const findNode = (doc: VectorDocument, id: string): VectorNode | null =>
  flattenNodes(doc).find((f) => f.node.id === id)?.node ?? null;

/** Top-level selectable node ids (the Selection tool's universe). */
export const selectableTopLevel = (doc: VectorDocument): string[] =>
  flattenNodes(doc)
    .filter((f) => f.ancestors.length === 0 && f.selectable)
    .map((f) => f.node.id);

// --- Select menu ----------------------------------------------------------

export const selectAll = (doc: VectorDocument): string[] => selectableTopLevel(doc);

const rectsIntersect = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

export function selectOnActiveArtboard(doc: VectorDocument): string[] {
  const board = activeArtboard(doc);
  return doc.nodes
    .filter((n) => selectableTopLevel(doc).includes(n.id) && rectsIntersect(nodeBounds(n), board))
    .map((n) => n.id);
}

export function selectInverse(doc: VectorDocument, current: string[]): string[] {
  const set = new Set(current);
  return selectableTopLevel(doc).filter((id) => !set.has(id));
}

/** Reselect: the previous selection, filtered to nodes that still exist. */
export function reselect(doc: VectorDocument, previous: string[]): string[] {
  const alive = new Set(selectableTopLevel(doc));
  return previous.filter((id) => alive.has(id));
}

// --- Select > Same --------------------------------------------------------

export type SameCriterion =
  | 'appearance'
  | 'appearance-attribute'
  | 'blending-mode'
  | 'fill-and-stroke'
  | 'fill-colour'
  | 'opacity'
  | 'stroke-colour'
  | 'stroke-weight'
  | 'graphic-style'
  | 'shape'
  | 'symbol-instance'
  | 'link-block-series';

const stripIds = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stripIds);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([k]) => k !== 'id')
        .map(([k, v]) => [k, stripIds(v)]),
    );
  }
  return value;
};
const appearanceKey = (a: Appearance): string => JSON.stringify(stripIds(a));
const paintKey = (doc: VectorDocument, paint: Paint): string =>
  paint.type === 'none'
    ? 'none'
    : `${paint.type}:${paintBaseColor(paint, doc.swatches) ?? JSON.stringify(stripIds(paint))}`;

function sameKey(doc: VectorDocument, node: VectorNode, criterion: SameCriterion): string {
  const fill = proxyPaint(node.appearance, 'fill');
  const stroke = proxyPaint(node.appearance, 'stroke');
  const strokeItem = node.appearance.items.find((i) => i.kind === 'stroke');
  switch (criterion) {
    case 'appearance':
      return appearanceKey(node.appearance);
    case 'appearance-attribute':
      return node.appearance.items.map((i) => i.kind).join('+');
    case 'blending-mode':
      return node.appearance.blendMode ?? 'normal';
    case 'fill-and-stroke':
      return `${paintKey(doc, fill)}|${paintKey(doc, stroke)}`;
    case 'fill-colour':
      return paintKey(doc, fill);
    case 'opacity':
      return String(node.appearance.opacity);
    case 'stroke-colour':
      return paintKey(doc, stroke);
    case 'stroke-weight':
      return String(strokeItem?.stroke?.weight ?? 0);
    case 'graphic-style': {
      const style = doc.graphicStyles.find(
        (s) => appearanceKey(s.appearance) === appearanceKey(node.appearance),
      );
      return style ? `style:${style.id}` : `own:${appearanceKey(node.appearance)}`;
    }
    case 'shape':
      return node.kind === 'shape' ? `shape:${node.shape}:${node.sides ?? ''}` : node.kind;
    case 'symbol-instance':
      return node.kind === 'symbol' ? `symbol:${node.symbolId}` : node.kind;
    case 'link-block-series':
      return node.kind === 'image' ? `link:${node.linkPath ?? node.src ?? ''}` : node.kind;
  }
}

/** Select > Same: top-level selectable nodes matching the reference node. */
export function selectSame(
  doc: VectorDocument,
  referenceId: string,
  criterion: SameCriterion,
): string[] {
  const reference = findNode(doc, referenceId);
  if (!reference) return [];
  const key = sameKey(doc, reference, criterion);
  const selectable = new Set(selectableTopLevel(doc));
  return doc.nodes
    .filter((n) => selectable.has(n.id) && sameKey(doc, n, criterion) === key)
    .map((n) => n.id);
}

// --- Select > Object ------------------------------------------------------

export type ObjectCriterion =
  | 'all-text'
  | 'point-text'
  | 'area-text'
  | 'brushes'
  | 'clipping-masks'
  | 'stray-points'
  | 'direction-handles';

export interface AnchorRef {
  nodeId: string;
  subpath: number;
  anchor: number;
}

export function selectObject(
  doc: VectorDocument,
  criterion: ObjectCriterion,
): { nodeIds: string[]; anchors: AnchorRef[] } {
  const nodeIds: string[] = [];
  const anchors: AnchorRef[] = [];
  for (const { node, selectable } of flattenNodes(doc)) {
    if (!selectable) continue;
    switch (criterion) {
      case 'all-text':
        if (node.kind === 'text') nodeIds.push(node.id);
        break;
      case 'point-text':
        if (node.kind === 'text' && (node.mode ?? 'point') === 'point') nodeIds.push(node.id);
        break;
      case 'area-text':
        if (node.kind === 'text' && node.mode === 'area') nodeIds.push(node.id);
        break;
      case 'brushes':
        if (node.appearance.items.some((i) => i.kind === 'stroke' && i.brushId))
          nodeIds.push(node.id);
        break;
      case 'clipping-masks':
        if (node.kind === 'group' && node.clip) nodeIds.push(node.id);
        break;
      case 'stray-points':
        if (node.kind === 'path' && node.subpaths.some((sp) => sp.anchors.length === 1))
          nodeIds.push(node.id);
        break;
      case 'direction-handles':
        if (node.kind === 'path') {
          node.subpaths.forEach((sp, s) => {
            sp.anchors.forEach((a, i) => {
              if (a.inHandle || a.outHandle)
                anchors.push({ nodeId: node.id, subpath: s, anchor: i });
            });
          });
          if (anchors.some((a) => a.nodeId === node.id)) nodeIds.push(node.id);
        }
        break;
    }
  }
  return { nodeIds, anchors };
}

// --- Magic Wand -----------------------------------------------------------

export interface MagicWandOptions {
  fillColour: boolean;
  strokeColour: boolean;
  strokeWeight: boolean;
  opacity: boolean;
  blendingMode: boolean;
  /** Colour tolerance 0..255 per channel distance; weight/opacity tolerance. */
  tolerance: number;
}
export const defaultMagicWand = (): MagicWandOptions => ({
  fillColour: true,
  strokeColour: false,
  strokeWeight: false,
  opacity: false,
  blendingMode: false,
  tolerance: 32,
});

const rgb = (hex: string | null): [number, number, number] | null => {
  if (!hex) return null;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1] ?? '0', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const colourDistance = (a: string | null, b: string | null): number => {
  if (a === b) return 0;
  const ca = rgb(a);
  const cb = rgb(b);
  if (!ca || !cb) return Number.POSITIVE_INFINITY;
  return Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]);
};

export function magicWand(
  doc: VectorDocument,
  referenceId: string,
  options: MagicWandOptions = defaultMagicWand(),
): string[] {
  const reference = findNode(doc, referenceId);
  if (!reference) return [];
  const refFill = paintBaseColor(proxyPaint(reference.appearance, 'fill'), doc.swatches);
  const refStroke = paintBaseColor(proxyPaint(reference.appearance, 'stroke'), doc.swatches);
  const refWeight =
    reference.appearance.items.find((i) => i.kind === 'stroke')?.stroke?.weight ?? 0;
  const selectable = new Set(selectableTopLevel(doc));
  return doc.nodes
    .filter((node) => {
      if (!selectable.has(node.id)) return false;
      if (
        options.fillColour &&
        colourDistance(paintBaseColor(proxyPaint(node.appearance, 'fill'), doc.swatches), refFill) >
          options.tolerance
      )
        return false;
      if (
        options.strokeColour &&
        colourDistance(
          paintBaseColor(proxyPaint(node.appearance, 'stroke'), doc.swatches),
          refStroke,
        ) > options.tolerance
      )
        return false;
      const weight = node.appearance.items.find((i) => i.kind === 'stroke')?.stroke?.weight ?? 0;
      if (options.strokeWeight && Math.abs(weight - refWeight) > options.tolerance / 32)
        return false;
      if (
        options.opacity &&
        Math.abs(node.appearance.opacity - reference.appearance.opacity) > options.tolerance / 255
      )
        return false;
      if (
        options.blendingMode &&
        (node.appearance.blendMode ?? 'normal') !== (reference.appearance.blendMode ?? 'normal')
      )
        return false;
      return true;
    })
    .map((n) => n.id);
}

// --- Marquee / Lasso / group ascent ---------------------------------------

export const pointInPolygon = (p: Vec, polygon: Vec[]): boolean => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a === undefined || b === undefined) continue;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
};
export const rectContains = (r: Rect, p: Vec): boolean =>
  p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

function anchorsWhere(
  doc: VectorDocument,
  test: (p: Vec) => boolean,
): { nodeIds: string[]; anchors: AnchorRef[] } {
  const anchors: AnchorRef[] = [];
  for (const { node, selectable } of flattenNodes(doc)) {
    if (!selectable || node.kind !== 'path') continue;
    node.subpaths.forEach((sp, s) => {
      sp.anchors.forEach((a, i) => {
        if (test(a.point)) anchors.push({ nodeId: node.id, subpath: s, anchor: i });
      });
    });
  }
  return { nodeIds: [...new Set(anchors.map((a) => a.nodeId))], anchors };
}

/** Marquee: objects intersecting (or contained by) the rect, or anchors in it. */
export function marqueeSelect(
  doc: VectorDocument,
  rect: Rect,
  mode: 'objects' | 'anchors' = 'objects',
  contain = false,
): { nodeIds: string[]; anchors: AnchorRef[] } {
  if (mode === 'anchors') return anchorsWhere(doc, (p) => rectContains(rect, p));
  const selectable = new Set(selectableTopLevel(doc));
  const nodeIds = doc.nodes
    .filter((n) => {
      if (!selectable.has(n.id)) return false;
      const b = nodeBounds(n);
      return contain
        ? rectContains(rect, { x: b.x, y: b.y }) &&
            rectContains(rect, { x: b.x + b.width, y: b.y + b.height })
        : rectsIntersect(b, rect);
    })
    .map((n) => n.id);
  return { nodeIds, anchors: [] };
}

/** Lasso: freeform polygon over objects (bounds centre) or anchors. */
export function lassoSelect(
  doc: VectorDocument,
  polygon: Vec[],
  mode: 'objects' | 'anchors' = 'objects',
): { nodeIds: string[]; anchors: AnchorRef[] } {
  if (polygon.length < 3) return { nodeIds: [], anchors: [] };
  if (mode === 'anchors') return anchorsWhere(doc, (p) => pointInPolygon(p, polygon));
  const selectable = new Set(selectableTopLevel(doc));
  const nodeIds = doc.nodes
    .filter((n) => {
      if (!selectable.has(n.id)) return false;
      const b = nodeBounds(n);
      const corners: Vec[] = [
        { x: b.x, y: b.y },
        { x: b.x + b.width, y: b.y },
        { x: b.x + b.width, y: b.y + b.height },
        { x: b.x, y: b.y + b.height },
        { x: b.x + b.width / 2, y: b.y + b.height / 2 },
      ];
      return corners.some((c) => pointInPolygon(c, polygon));
    })
    .map((n) => n.id);
  return { nodeIds, anchors: [] };
}

/**
 * Group Selection tool: first click selects the innermost group holding
 * the hit node; repeated clicks ascend one nesting level each time.
 */
export function groupSelectionAscend(
  doc: VectorDocument,
  hitNodeId: string,
  currentSelectedId: string | null,
): string | null {
  const flat = flattenNodes(doc).find((f) => f.node.id === hitNodeId);
  if (!flat) return null;
  const chain = [...flat.ancestors, hitNodeId];
  if (!currentSelectedId || !chain.includes(currentSelectedId)) {
    return flat.ancestors[flat.ancestors.length - 1] ?? hitNodeId;
  }
  const index = chain.indexOf(currentSelectedId);
  return (index > 0 ? chain[index - 1] : chain[0]) ?? hitNodeId;
}

// --- Saved selections -----------------------------------------------------

export function saveSelection(
  doc: VectorDocument,
  name: string,
  nodeIds: string[],
): VectorDocument {
  const trimmed = name.trim() || 'Selection';
  const existing = doc.savedSelections.find((s) => s.name === trimmed);
  const entry: SavedSelection = {
    id: existing?.id ?? newId('selection'),
    name: trimmed,
    nodeIds: [...new Set(nodeIds)],
  };
  return {
    ...doc,
    savedSelections: existing
      ? doc.savedSelections.map((s) => (s.id === existing.id ? entry : s))
      : [...doc.savedSelections, entry],
  };
}

export const deleteSavedSelection = (doc: VectorDocument, id: string): VectorDocument => ({
  ...doc,
  savedSelections: doc.savedSelections.filter((s) => s.id !== id),
});

export const renameSavedSelection = (
  doc: VectorDocument,
  id: string,
  name: string,
): VectorDocument => ({
  ...doc,
  savedSelections: doc.savedSelections.map((s) =>
    s.id === id ? { ...s, name: name.trim() || s.name } : s,
  ),
});

/** Apply a saved selection: ids that still exist and are selectable. */
export function applySavedSelection(doc: VectorDocument, id: string): string[] {
  const saved = doc.savedSelections.find((s) => s.id === id);
  if (!saved) return [];
  const selectable = new Set(
    flattenNodes(doc)
      .filter((f) => f.selectable)
      .map((f) => f.node.id),
  );
  return saved.nodeIds.filter((nodeId) => selectable.has(nodeId));
}

// --- Lock / hide ----------------------------------------------------------

const mapNodes = (
  doc: VectorDocument,
  fn: (node: VectorNode, topLevel: boolean) => VectorNode,
): VectorDocument => {
  const walk = (nodes: VectorNode[], top: boolean): VectorNode[] =>
    nodes.map((node) => {
      const mapped = fn(node, top);
      return mapped.kind === 'group'
        ? { ...mapped, children: walk(mapped.children, false) }
        : mapped;
    });
  return { ...doc, nodes: walk(doc.nodes, true) };
};

export const lockSelected = (doc: VectorDocument, ids: string[]): VectorDocument => {
  const set = new Set(ids);
  return mapNodes(doc, (n) => (set.has(n.id) ? { ...n, locked: true } : n));
};
export const hideSelected = (doc: VectorDocument, ids: string[]): VectorDocument => {
  const set = new Set(ids);
  return mapNodes(doc, (n) => (set.has(n.id) ? { ...n, visible: false } : n));
};
export const unlockAll = (doc: VectorDocument): VectorDocument =>
  mapNodes({ ...doc, layers: doc.layers.map((l) => ({ ...l, locked: l.template })) }, (n) =>
    n.locked ? { ...n, locked: false } : n,
  );
export const showAll = (doc: VectorDocument): VectorDocument =>
  mapNodes({ ...doc, layers: doc.layers.map((l) => ({ ...l, visible: true })) }, (n) =>
    n.visible ? n : { ...n, visible: true },
  );

// --- Delete semantics -----------------------------------------------------

/** Delete objects (any depth; empty groups left behind are pruned). */
export function deleteNodes(doc: VectorDocument, ids: string[]): VectorDocument {
  const set = new Set(ids);
  const prune = (nodes: VectorNode[]): VectorNode[] =>
    nodes
      .filter((n) => !set.has(n.id))
      .map((n) => (n.kind === 'group' ? { ...n, children: prune(n.children) } : n))
      .filter((n) => n.kind !== 'group' || n.children.length > 0 || n.clip);
  return { ...doc, nodes: prune(doc.nodes) };
}

/**
 * Delete anchors: removing anchors from a closed subpath keeps it closed;
 * an open subpath splits at each removed anchor; fragments under two
 * anchors (three for closed) are dropped.
 */
export function deleteAnchors(doc: VectorDocument, refs: AnchorRef[]): VectorDocument {
  const byNode = new Map<string, Set<string>>();
  for (const ref of refs) {
    const set = byNode.get(ref.nodeId) ?? new Set<string>();
    set.add(`${ref.subpath}:${ref.anchor}`);
    byNode.set(ref.nodeId, set);
  }
  return mapNodes(doc, (node) => {
    const drop = byNode.get(node.id);
    if (!drop || node.kind !== 'path') return node;
    const subpaths = node.subpaths.flatMap((sp, s) => {
      const kept = sp.anchors.filter((_, i) => !drop.has(`${s}:${i}`));
      if (kept.length === sp.anchors.length) return [sp];
      if (sp.closed) return kept.length >= 3 ? [{ closed: true, anchors: kept }] : [];
      const fragments: (typeof sp)[] = [];
      let run: typeof sp.anchors = [];
      sp.anchors.forEach((a, i) => {
        if (drop.has(`${s}:${i}`)) {
          if (run.length >= 2) fragments.push({ closed: false, anchors: run });
          run = [];
        } else run.push(a);
      });
      if (run.length >= 2) fragments.push({ closed: false, anchors: run });
      return fragments;
    });
    return { ...node, subpaths };
  });
}

/** Delete one segment: open subpath splits; closed subpath opens. */
export function deleteSegment(
  doc: VectorDocument,
  nodeId: string,
  subpathIndex: number,
  segmentIndex: number,
): VectorDocument {
  return mapNodes(doc, (node) => {
    if (node.id !== nodeId || node.kind !== 'path') return node;
    const subpaths = node.subpaths.flatMap((sp, s) => {
      if (s !== subpathIndex) return [sp];
      const n = sp.anchors.length;
      if (sp.closed) {
        const rotated = Array.from(
          { length: n },
          (_, i) => sp.anchors[(segmentIndex + 1 + i) % n],
        ).filter((anchor) => anchor !== undefined);
        return [{ closed: false, anchors: rotated }];
      }
      const left = sp.anchors.slice(0, segmentIndex + 1);
      const right = sp.anchors.slice(segmentIndex + 1);
      return [
        ...(left.length >= 2 ? [{ closed: false, anchors: left }] : []),
        ...(right.length >= 2 ? [{ closed: false, anchors: right }] : []),
      ];
    });
    return { ...node, subpaths };
  });
}

/** Move direct-selected anchors (and their handles) by a delta. */
export function moveAnchors(
  doc: VectorDocument,
  refs: AnchorRef[],
  dx: number,
  dy: number,
): VectorDocument {
  const byNode = new Map<string, Set<string>>();
  for (const ref of refs) {
    const set = byNode.get(ref.nodeId) ?? new Set<string>();
    set.add(`${ref.subpath}:${ref.anchor}`);
    byNode.set(ref.nodeId, set);
  }
  const shift = (v?: Vec): Vec | undefined => (v ? { x: v.x + dx, y: v.y + dy } : undefined);
  return mapNodes(doc, (node) => {
    const set = byNode.get(node.id);
    if (!set || node.kind !== 'path') return node;
    return {
      ...node,
      subpaths: node.subpaths.map((sp, s) => ({
        ...sp,
        anchors: sp.anchors.map((a, i) =>
          set.has(`${s}:${i}`)
            ? {
                ...a,
                point: { x: a.point.x + dx, y: a.point.y + dy },
                inHandle: shift(a.inHandle),
                outHandle: shift(a.outHandle),
              }
            : a,
        ),
      })),
    };
  });
}

// --- Clipboard ------------------------------------------------------------

export interface ClipboardPayload {
  nodes: VectorNode[];
  layers: LayerDef[];
}

export function copyNodes(doc: VectorDocument, ids: string[]): ClipboardPayload {
  const set = new Set(ids);
  const nodes = doc.nodes.filter((n) => set.has(n.id)).map((n) => structuredClone(n));
  const layerIds = new Set(nodes.map((n) => n.layerId).filter(Boolean));
  return { nodes, layers: doc.layers.filter((l) => layerIds.has(l.id)).map((l) => ({ ...l })) };
}

export type PasteMode = 'front' | 'back' | 'in-place' | 'offset';

/**
 * Paste variants: front (top of stack, offset), back (bottom, offset),
 * in-place (exact position, top), offset (centred on active artboard).
 * Paste-remembers-layers honours the document toggle via layer mapping.
 */
export function pasteClipboard(
  doc: VectorDocument,
  payload: ClipboardPayload,
  mode: PasteMode = 'front',
): { document: VectorDocument; nodeIds: string[] } {
  let next: VectorDocument = structuredClone(doc);
  const layerMap = new Map<string, string>();
  if (next.pasteRemembersLayers) {
    for (const source of payload.layers) {
      const existing = next.layers.find((l) => l.name === source.name);
      if (existing) layerMap.set(source.id, existing.id);
      else {
        const layer: LayerDef = {
          ...structuredClone(source),
          id: newId('layer'),
          locked: source.template,
        };
        next = { ...next, layers: [...next.layers, layer] };
        layerMap.set(source.id, layer.id);
      }
    }
  }
  const board = activeArtboard(next);
  const payloadBounds = boundsOf(payload.nodes);
  const dx =
    mode === 'offset' && payloadBounds
      ? board.x + board.width / 2 - (payloadBounds.x + payloadBounds.width / 2)
      : mode === 'in-place'
        ? 0
        : 12;
  const dy =
    mode === 'offset' && payloadBounds
      ? board.y + board.height / 2 - (payloadBounds.y + payloadBounds.height / 2)
      : mode === 'in-place'
        ? 0
        : 12;
  const copies = payload.nodes.map((node) => {
    const copy = cloneNodeWithNewIds(node);
    copy.layerId = (node.layerId ? layerMap.get(node.layerId) : undefined) ?? next.activeLayerId;
    return dx === 0 && dy === 0 ? copy : transformNode(copy, translateMatrix(dx, dy));
  });
  next = {
    ...next,
    nodes: mode === 'back' ? [...copies, ...next.nodes] : [...next.nodes, ...copies],
  };
  return { document: next, nodeIds: copies.map((c) => c.id) };
}

/** Cut: copy payload + document without the cut nodes. */
export function cutNodes(
  doc: VectorDocument,
  ids: string[],
): { document: VectorDocument; clipboard: ClipboardPayload } {
  return { document: deleteNodes(doc, ids), clipboard: copyNodes(doc, ids) };
}
