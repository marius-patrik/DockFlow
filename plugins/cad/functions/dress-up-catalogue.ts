import { CHAMFER_MODES, FACE_SETS, FILLET_MODES } from './dress-up';

export function dressUpCatalogue() {
  return {
    filletModes: FILLET_MODES,
    chamferModes: CHAMFER_MODES,
    faceSets: FACE_SETS,
    edgeSelectors: ['all', 'vertical', 'horizontal'] as const,
    continuity: ['tangent', 'curvature'] as const,
    maxStations: 16,
    maxCornerSetback: 0.45,
  };
}
