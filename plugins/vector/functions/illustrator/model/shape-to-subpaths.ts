import { liveShapeSubpaths } from '../live-shape-subpaths';
import type { VectorNode } from './model-entities';
import type { Subpath } from './model-types';

export function shapeToSubpaths(node: Extract<VectorNode, { kind: 'shape' }>): Subpath[] {
  return liveShapeSubpaths(node);
}
