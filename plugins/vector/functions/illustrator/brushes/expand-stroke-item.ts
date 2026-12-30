import {
  type AppearanceItem,
  fillItem,
  newId,
  nodeSubpaths,
  type Subpath,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { artNodes } from './art-nodes';
import { bristleSubpaths } from './bristle-subpaths';
import { calligraphicSubpaths } from './calligraphic-subpaths';
import { patternNodes } from './pattern-nodes';
import { scatterNodes } from './scatter-nodes';
import { widthOutlineSubpaths } from './width-outline-subpaths';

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
