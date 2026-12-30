import {
  PATCH_EDGE_CONDITIONS,
  RULED_DIRECTION_TYPES,
  SURFACE_EXTENSION_TYPES,
  SURFACE_KEEPS,
  SURFACE_OPERATIONS,
  SURFACE_PLANES,
} from './surface';

export function surfaceCatalogue() {
  return {
    operations: [...SURFACE_OPERATIONS],
    patchEdgeConditions: PATCH_EDGE_CONDITIONS,
    ruledDirectionTypes: RULED_DIRECTION_TYPES,
    keeps: SURFACE_KEEPS,
    extensionTypes: SURFACE_EXTENSION_TYPES,
    planes: [...SURFACE_PLANES],
  };
}
