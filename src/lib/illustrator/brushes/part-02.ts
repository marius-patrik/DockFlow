import {
  type AppearanceItem,
  type BrushArtwork,
  type BrushDef,
  type BrushKind,
  defaultAppearance,
  defaultBrush,
  fillItem,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
  type WidthPoint,
} from '../model';
import {
  artNodes,
  bristleSubpaths,
  calligraphicSubpaths,
  patternNodes,
  sampleSubpath,
  scatterNodes,
  widthOutlineSubpaths,
} from './part-01';

/**
 * Expand one brush/width stroke item to filled path nodes.
 * Returns null when the item is a plain uniform stroke.
 */
export function expandStrokeItem(
  doc: VectorDocument,
  node: VectorNode,
  item: AppearanceItem,
): VectorNode[] | null {
  if (item.kind !== 'stroke' || !item.stroke) return null;
  const brush = item.brushId ? doc.brushes.find((b) => b.id === item.brushId) : undefined;
  const filled = (subpaths: Subpath[], opacity = 1): VectorNode[] =>
    subpaths.length
      ? [
          {
            kind: 'path',
            id: newId('brush-stroke'),
            name: brush ? `${brush.name} stroke` : 'Width stroke',
            subpaths,
            appearance: {
              items: [
                { ...fillItem(item.paint), opacity: item.opacity, blendMode: item.blendMode },
              ],
              opacity,
            },
            visible: true,
            locked: false,
          },
        ]
      : [];
  if (brush) {
    switch (brush.kind) {
      case 'calligraphic':
        return filled(calligraphicSubpaths(nodeSubpaths(node), brush, item.stroke));
      case 'bristle': {
        const result = bristleSubpaths(nodeSubpaths(node), brush, item.stroke);
        return filled(result.subpaths, result.opacity);
      }
      case 'scatter':
        return scatterNodes(doc, node, item, brush);
      case 'art':
        return artNodes(doc, node, item, brush);
      case 'pattern':
        return patternNodes(doc, node, item, brush);
    }
  }
  if (item.stroke.widthPoints && item.stroke.widthPoints.length > 0) {
    return filled(widthOutlineSubpaths(nodeSubpaths(node), item.stroke));
  }
  return null;
}

/** Snapshot selected artwork as brush artwork (scatter/art/pattern). */
export function artworkFromNodes(nodes: VectorNode[]): BrushArtwork | null {
  if (nodes.length === 0) return null;
  const boxes = nodes.map((node) => nodeBounds(node));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const width = Math.max(...boxes.map((b) => b.x + b.width)) - x || 1;
  const height = Math.max(...boxes.map((b) => b.y + b.height)) - y || 1;
  const subpaths = nodes.flatMap((node) =>
    nodeSubpaths(node).map((sp) => ({
      closed: sp.closed,
      anchors: sp.anchors.map((a) => ({
        point: { x: a.point.x - x, y: a.point.y - y },
        inHandle: a.inHandle ? { x: a.inHandle.x - x, y: a.inHandle.y - y } : undefined,
        outHandle: a.outHandle ? { x: a.outHandle.x - x, y: a.outHandle.y - y } : undefined,
        smooth: a.smooth,
      })),
    })),
  );
  return {
    subpaths,
    appearance: structuredClone(nodes[0]?.appearance ?? defaultAppearance()),
    width,
    height,
  };
}

/** Create a brush: from selected artwork, or from scratch (calligraphic/bristle). */
export function createBrush(
  doc: VectorDocument,
  kind: BrushKind,
  name: string,
  sourceIds: string[] = [],
): { document: VectorDocument; brush: BrushDef } {
  const brush = defaultBrush(kind, name);
  if (kind === 'scatter' || kind === 'art' || kind === 'pattern') {
    const artwork = artworkFromNodes(doc.nodes.filter((n) => sourceIds.includes(n.id)));
    if (artwork) brush.artwork = artwork;
  }
  return { document: { ...doc, brushes: [...doc.brushes, brush] }, brush };
}

/** Apply (or remove, brushId null) a brush on selected nodes' strokes. */
export function applyBrush(
  doc: VectorDocument,
  ids: string[],
  brushId: string | null,
): VectorDocument {
  const idSet = new Set(ids);
  const mapNode = (node: VectorNode): VectorNode => {
    if (node.kind === 'group') return { ...node, children: node.children.map(mapNode) };
    if (!idSet.has(node.id)) return node;
    const hasStroke = node.appearance.items.some((i) => i.kind === 'stroke');
    const items = hasStroke
      ? node.appearance.items.map((item) =>
          item.kind === 'stroke' ? { ...item, brushId: brushId ?? undefined } : item,
        )
      : brushId
        ? [{ ...strokeItem(solidPaint('#1c1c1e'), 2), brushId }, ...node.appearance.items]
        : node.appearance.items;
    return { ...node, appearance: { ...node.appearance, items } };
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

export function usedBrushIds(doc: VectorDocument): Set<string> {
  const used = new Set<string>();
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      for (const item of node.appearance.items) if (item.brushId) used.add(item.brushId);
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  return used;
}

export function deleteUnusedBrushes(doc: VectorDocument): VectorDocument {
  const used = usedBrushIds(doc);
  return { ...doc, brushes: doc.brushes.filter((b) => used.has(b.id)) };
}

/** Expand brush strokes on selected nodes to plain paths (Expand Appearance). */
export function expandBrushStrokes(doc: VectorDocument, ids: string[]): VectorDocument {
  const idSet = new Set(ids);
  const expandNode = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group') {
      return [{ ...node, children: node.children.flatMap(expandNode) }];
    }
    if (!idSet.has(node.id)) return [node];
    const extra: VectorNode[] = [];
    const items = node.appearance.items.filter((item) => {
      const expanded = expandStrokeItem(doc, node, item);
      if (expanded) {
        extra.push(...expanded);
        return false;
      }
      return true;
    });
    const base: VectorNode[] =
      items.length > 0 ? [{ ...node, appearance: { ...node.appearance, items } }] : [];
    return [...base, ...extra];
  };
  return { ...doc, nodes: doc.nodes.flatMap(expandNode) };
}

/** Nearest point on a node's subpaths: position t + distance (Width tool). */
export function nearestPathPosition(
  node: VectorNode,
  point: Vec,
): { t: number; distance: number } | null {
  let best: { t: number; distance: number } | null = null;
  for (const sp of nodeSubpaths(node)) {
    for (const sample of sampleSubpath(sp, 2)) {
      const distance = Math.hypot(sample.point.x - point.x, sample.point.y - point.y);
      if (!best || distance < best.distance) best = { t: sample.t, distance };
    }
  }
  return best;
}

/** Distance from a point to the path at position t (width drag). */
export function distanceAtPosition(node: VectorNode, point: Vec, position: number): number {
  let best = Infinity;
  for (const sp of nodeSubpaths(node)) {
    for (const sample of sampleSubpath(sp, 2)) {
      if (Math.abs(sample.t - position) < 0.02) {
        best = Math.min(best, Math.hypot(sample.point.x - point.x, sample.point.y - point.y));
      }
    }
  }
  return best;
}

/** Set/replace width points on a node's stroke items. */
export function setWidthPoints(
  doc: VectorDocument,
  nodeId: string,
  points: WidthPoint[],
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.id === nodeId
        ? {
            ...node,
            appearance: {
              ...node.appearance,
              items: node.appearance.items.map((item) =>
                item.kind === 'stroke' && item.stroke
                  ? { ...item, stroke: { ...item.stroke, widthPoints: points } }
                  : item,
              ),
            },
          }
        : node,
    ),
  };
}
