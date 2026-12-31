import type {
  BlenderMetaballElement,
  BlenderObject,
  MetaballElementType,
  Vec3,
} from './scene-types';

export const MAX_GRID_POINTS = 1_200_000;

export interface MetaballFamily {
  basis: BlenderObject;
  /** Every family element expressed in the basis object's local space. */
  elements: BlenderMetaballElement[];
  memberIds: string[];
}

export type MetaballOperator =
  | { type: 'addElement'; elementType: MetaballElementType; co?: Vec3 }
  | { type: 'deleteElement'; elementIndex: number }
  | { type: 'duplicateElement'; elementIndex: number }
  | { type: 'setElementType'; elementIndex: number; elementType: MetaballElementType }
  | { type: 'moveElement'; elementIndex: number; co: Vec3 };

export interface MetaballStatistics {
  elements: number;
  negativeElements: number;
  threshold: number;
  vertices: number;
  faces: number;
  volume: number;
  surfaceArea: number;
  bounds: { min: Vec3; max: Vec3 };
  /** Field value at each element centre (blend strength readout). */
  centreField: number[];
}
export { applyMetaballOperator } from './apply-metaball-operator';
export { defaultMetaball } from './default-metaball';
export { defaultMetaballElement } from './default-metaball-element';
export { evaluateMetaballFamilyMesh } from './evaluate-metaball-family-mesh';
export { evaluateMetaballMesh } from './evaluate-metaball-mesh';
export { metaballBounds } from './metaball-bounds';
export { metaballElementField } from './metaball-element-field';
export { metaballFamily } from './metaball-family';
export { metaballField } from './metaball-field';
export { metaballStatistics } from './metaball-statistics';
