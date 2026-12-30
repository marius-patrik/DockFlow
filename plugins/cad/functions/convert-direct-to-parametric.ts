import type { CadBaseFeature, CadDesign } from '../cad-types';

/**
 * Convert a direct design to parametric: history starts from the
 * current state — capture on, marker to end, current geometry
 * recorded as the base feature when none exists.
 */
export function convertDirectToParametric(design: CadDesign): {
  document: CadDesign;
  baseFeature: CadBaseFeature;
} {
  const baseFeature: CadBaseFeature = design.baseFeature ?? {
    id: 'base-feature',
    name: 'Base feature',
    source: 'direct modelling conversion',
    format: 'internal',
  };
  return {
    baseFeature,
    document: {
      ...design,
      historyCapture: true,
      baseFeature,
      timelineMarker: design.features.length,
    },
  };
}
