import { ALIGN_FACES, COMBINE_OPERATIONS, PULL_AXES, TOOL_SHAPES } from './modify';

export function modifyCatalogue() {
  return {
    pullAxes: PULL_AXES,
    combineOperations: COMBINE_OPERATIONS,
    toolShapes: TOOL_SHAPES,
    alignFaces: ALIGN_FACES,
    maxDraftAngleDeg: 89,
  };
}
