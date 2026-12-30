import {
  FORM_CONVERT_TARGETS,
  FORM_DISPLAY_MODES,
  FORM_OPERATIONS,
  FORM_PRIMITIVES,
  FORM_SELECTION_MODES,
  FORM_SYMMETRY_PLANES,
} from './form-types';

export function formCatalogue() {
  return {
    primitives: [...FORM_PRIMITIVES],
    displayModes: [...FORM_DISPLAY_MODES],
    selectionModes: [...FORM_SELECTION_MODES],
    convertTargets: [...FORM_CONVERT_TARGETS],
    symmetryPlanes: [...FORM_SYMMETRY_PLANES],
    operations: [...FORM_OPERATIONS],
    maxSegments: 64,
  };
}
