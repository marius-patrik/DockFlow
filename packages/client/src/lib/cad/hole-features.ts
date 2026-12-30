import type { CadDesign, CadHoleFeature } from '../cad-types';

export function holeFeatures(design: CadDesign): CadHoleFeature[] {
  return design.features.filter(
    (feature): feature is CadHoleFeature => feature.kind === 'hole' && !feature.suppressed,
  );
}
