import {
  EDGE_CONDITIONS,
  EXTEND_EDGES,
  EXTEND_TYPES,
  RULED_DIRECTION_TYPES,
  SURFACE_KINDS,
  SWEEP_ORIENTATIONS,
  TRIM_FACES,
  TRIM_KEEP_SIDES,
  TRIM_TOOLS,
} from './surfaces';

export function surfaceCatalogue() {
  return {
    kinds: SURFACE_KINDS,
    orientations: SWEEP_ORIENTATIONS,
    edgeConditions: EDGE_CONDITIONS,
    ruledDirectionTypes: RULED_DIRECTION_TYPES,
    trimTools: TRIM_TOOLS,
    trimKeepSides: TRIM_KEEP_SIDES,
    trimFaces: TRIM_FACES,
    extendTypes: EXTEND_TYPES,
    extendEdges: EXTEND_EDGES,
    maxPolylinePoints: 1000,
    maxRails: 2,
  };
}
