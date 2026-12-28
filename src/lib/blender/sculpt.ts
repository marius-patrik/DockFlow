/** Split into declaration parts under ./sculpt/ so no single file is a god-file. */
export {
  SCULPT_BRUSHES,
  defaultSculptBrush,
  clampSculptValue,
  normalizeSculptBrush,
  sculptFalloffWeight,
  sculptDataOf,
  cloneSculptMesh,
  vertexNormals,
  resampleStroke,
  symmetryDabs,
  sculptPressureResponse,
  stabilizeStroke,
} from './sculpt/part-01';
export type { SculptBrushType, SculptFalloff, SculptBrush, SculptDab } from './sculpt/part-01';
export {
  applySculptStroke,
  SCULPT_FILTERS,
  applySculptFilter,
  applySculptMaskOperator,
} from './sculpt/part-02';
export type { SculptFilterType, SculptMaskOperator, SculptFaceSetOperator } from './sculpt/part-02';
export { applySculptFaceSetOperator, sculptStatistics } from './sculpt/part-03';
export type { SculptStatistics } from './sculpt/part-03';
export { dynamicTopology, voxelRemesh } from './sculpt-remesh';
export { SCULPT_STROKE_METHODS, type SculptStrokeMethod, strokeDabs } from './sculpt-stroke';
export type { BrushTexture } from './sculpt-texture';
