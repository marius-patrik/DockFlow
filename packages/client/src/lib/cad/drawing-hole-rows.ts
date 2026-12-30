import type { CadDesign } from '../cad-types';
import type { DrawingHoleRow } from './drawings';
import { holeCallout } from './hole-callout';
import { holeFeatures } from './hole-features';

export function drawingHoleRows(design: CadDesign): DrawingHoleRow[] {
  return holeFeatures(design).map((hole, index) => ({
    tag: `H${index + 1}`,
    featureId: hole.id,
    xMm: hole.position[0],
    yMm: hole.position[1],
    diameterMm: hole.diameter,
    depthMm: hole.throughAll ? 'through' : hole.depth,
    type: hole.holeType,
    callout: holeCallout(hole),
  }));
}
