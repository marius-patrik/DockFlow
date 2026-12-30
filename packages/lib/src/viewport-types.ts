/** Shared CAD geometry types for lib view3d/mesh helpers. */

export type CadVec3 = [number, number, number];

export interface CadBounds {
  min: CadVec3;
  max: CadVec3;
  centre: CadVec3;
  size: CadVec3;
  diagonal: number;
}
