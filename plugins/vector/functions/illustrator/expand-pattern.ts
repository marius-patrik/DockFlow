import {
  newId,
  nodeBounds,
  type Paint,
  type PatternPaint,
  type VectorDocument,
  type VectorNode,
} from './model';
import { patternPlacements } from './pattern-placements';
import { patternTileSize } from './pattern-tile-size';
import { translateNode } from './patterns-translate-node';

function motifShape(
  paint: PatternPaint,
  x: number,
  y: number,
  w: number,
  h: number,
  background: boolean,
): VectorNode {
  const color = background ? (paint.background ?? '#ffffff') : paint.foreground;
  const base = {
    id: newId('shape'),
    name: background ? 'Pattern Tile Background' : 'Pattern Motif',
    appearance: {
      items: [
        {
          id: newId('fill'),
          kind: 'fill',
          paint: { type: 'solid', color },
          opacity: 1,
          blendMode: 'normal',
          visible: true,
        },
      ],
      opacity: 1,
    },
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
  };
  if (!background && paint.motif === 'dots') {
    return {
      ...base,
      kind: 'shape',
      shape: 'ellipse',
      x: x + w * 0.22,
      y: y + h * 0.22,
      width: w * 0.56,
      height: h * 0.56,
    } as unknown as VectorNode;
  }
  const inset = background ? 0 : paint.motif === 'stripes' ? 0 : w * 0.1;
  return {
    ...base,
    kind: 'shape',
    shape: 'rect',
    x: x + inset,
    y: y + (background ? 0 : h * 0.1),
    width: background ? w : paint.motif === 'stripes' ? w / 2 : w - inset * 2,
    height: background ? h : h * 0.8,
  } as unknown as VectorNode;
}

/** Expand pattern fill to objects: tile copies (artwork snapshot or
 * motif shapes) grouped, replacing the pattern item with solid none. */
export function expandPattern(doc: VectorDocument, nodeId: string): VectorDocument {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node) return doc;
  const item = node.appearance.items.find((i) => i.paint.type === 'pattern');
  if (!item || item.paint.type !== 'pattern') return doc;
  const paint = item.paint;
  const bounds = nodeBounds(node);
  const { width, height } = patternTileSize(paint);
  const children: VectorNode[] = [];
  for (const place of patternPlacements(paint, bounds, 1024)) {
    if (paint.artwork?.length) {
      for (const art of paint.artwork) children.push(translateNode(art, place.x, place.y));
    } else if (paint.background) {
      children.push(motifShape(paint, place.x, place.y, width, height, true));
      children.push(motifShape(paint, place.x, place.y, width, height, false));
    } else {
      children.push(motifShape(paint, place.x, place.y, width, height, false));
    }
  }
  const group = {
    id: newId('group'),
    kind: 'group',
    name: 'Expanded Pattern',
    children,
    appearance: { items: [], opacity: 1 },
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
  } as unknown as VectorNode;
  const cleared = {
    ...node,
    appearance: {
      ...node.appearance,
      items: node.appearance.items.map((i) =>
        i.id === item.id ? { ...i, paint: { type: 'none' } as Paint } : i,
      ),
    },
  };
  return {
    ...doc,
    nodes: doc.nodes.flatMap((n) => (n.id === nodeId ? [cleared, group] : [n])),
  };
}
