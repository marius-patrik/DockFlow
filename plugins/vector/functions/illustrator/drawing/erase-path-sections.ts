import type { Vec, VectorNode } from '../model';
import { asPath } from './as-path';
import { eraseRuns } from './erase-runs';

/** Path Eraser: drag to erase path sections under the brush. */
export function erasePathSections(node: VectorNode, stroke: Vec[], radius: number): VectorNode[] {
  const path = asPath(node);
  if (!path) return [node];
  const subpaths = path.subpaths.flatMap((sp) => eraseRuns(sp, stroke, radius));
  if (subpaths.length === 0) return [];
  return [{ ...path, subpaths }];
}
