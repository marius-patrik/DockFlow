/** Split into declaration parts under ./sculpt/ so no single file is a god-file. */

export type { SculptBrush, SculptBrushType, SculptDab, SculptFalloff } from './sculpt/part-01';
export {
  clampSculptValue,
  cloneSculptMesh,
  defaultSculptBrush,
  normalizeSculptBrush,
  resampleStroke,
  SCULPT_BRUSHES,
  sculptDataOf,
  sculptFalloffWeight,
  sculptPressureResponse,
  stabilizeStroke,
  symmetryDabs,
  vertexNormals,
} from './sculpt/part-01';
export type { SculptFaceSetOperator, SculptFilterType, SculptMaskOperator } from './sculpt/part-02';
export {
  applySculptFilter,
  applySculptMaskOperator,
  applySculptStroke,
  SCULPT_FILTERS,
} from './sculpt/part-02';
export type { SculptStatistics } from './sculpt/part-03';
export { applySculptFaceSetOperator, sculptStatistics } from './sculpt/part-03';
export { dynamicTopology, voxelRemesh } from './sculpt-remesh';
export { SCULPT_STROKE_METHODS, type SculptStrokeMethod, strokeDabs } from './sculpt-stroke';
export type { BrushTexture } from './sculpt-texture';
