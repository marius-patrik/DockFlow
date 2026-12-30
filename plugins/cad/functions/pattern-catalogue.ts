import {
  COMPUTE_TYPES,
  MIRROR_FACES,
  ORIENTATIONS,
  PATTERN_TYPES,
  SPACING_TYPES,
  TARGET_TYPES,
} from './patterns';

export function patternCatalogue() {
  return {
    patternTypes: PATTERN_TYPES,
    spacingTypes: SPACING_TYPES,
    orientations: ORIENTATIONS,
    targetTypes: TARGET_TYPES,
    computeTypes: COMPUTE_TYPES,
    mirrorFaces: MIRROR_FACES,
    originPlanes: ['XY', 'XZ', 'YZ'] as const,
    maxCountPerDirection: 100,
    maxInstances: 1000,
  };
}
