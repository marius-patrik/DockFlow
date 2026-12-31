import { nodeBounds, type Vec, type VectorDocument, type VectorNode } from '../model';
import { asPath } from './as-path';
import { blobOutline } from './blob-outline';
import { defaultDrawingOptions } from './default-drawing-options';
import type { DrawingOptions } from './drawing-types';
import { erasePathSections } from './erase-path-sections';
import { normalizeDrawingOptions } from './normalize-drawing-options';
import type { StylusSample } from './stylus-types';

/**
 * Eraser: closed filled artwork gains an even-odd erased hole from
 * the brush outline; open paths lose the brushed sections.
 */
export function eraserStroke(
  doc: VectorDocument,
  points: Vec[],
  options: Partial<DrawingOptions> = {},
  samples: StylusSample[] = [],
): VectorDocument {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const hole = blobOutline(points, opts, samples);
  const nodes: VectorNode[] = [];
  for (const node of doc.nodes) {
    if (node.locked || !node.visible || (node.kind !== 'path' && node.kind !== 'shape')) {
      nodes.push(node);
      continue;
    }
    const b = nodeBounds(node);
    const hb = nodeBounds({
      kind: 'path',
      id: 'eraser',
      name: 'eraser',
      subpaths: [hole],
      appearance: node.appearance,
      visible: true,
      locked: false,
    });
    const overlaps =
      hb.x < b.x + b.width &&
      hb.x + hb.width > b.x &&
      hb.y < b.y + b.height &&
      hb.y + hb.height > b.y;
    if (!overlaps) {
      nodes.push(node);
      continue;
    }
    const path = asPath(node);
    if (!path) {
      nodes.push(node);
      continue;
    }
    if (path.subpaths.some((sp) => sp.closed)) {
      nodes.push({
        ...path,
        fillRule: 'evenodd',
        subpaths: [...path.subpaths, hole],
      });
    } else {
      nodes.push(...erasePathSections(path, points, opts.brushSize / 2));
    }
  }
  return { ...doc, nodes };
}
