import { densifySubpaths } from '../densify-subpaths';
import { mapSubpathPoints } from '../map-subpath-points';
import { nodeSubpaths, type Vec } from '../model';
import type { EvaluatedNode } from './evaluate-types';
import { toPathNode } from './to-path-node';

/** Map evaluated geometry through a point function (envelope/group fx). */
export function mapEvaluatedGeometry(
  evaluated: EvaluatedNode[],
  map: (p: Vec) => Vec,
  densifySegment = 8,
): EvaluatedNode[] {
  return evaluated.map((entry) => ({
    ...entry,
    node: toPathNode(
      entry.node,
      mapSubpathPoints(densifySubpaths(nodeSubpaths(entry.node), densifySegment), map),
      entry.node.appearance,
    ),
  }));
}
