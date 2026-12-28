/**
 * Image slice 7: Camera Raw develop + HDR / panorama / focus-stack merges
 * (docs/plans/photoshop-editor.md §8 slice 7). Pure server pixel work over
 * raw RGBA buffers with the existing sharp stack — no new dependencies.
 * Develop settings are stored on the layer next to the untouched source
 * PNG, so re-editing sliders re-renders from source (non-destructive,
 * smart-object style). Merges align by integer shift search and blend
 * deterministically; every procedure auto-exposes as an MCP tool.
 */

/** Split into declaration parts under ./image-raw/ so no single file is a god-file. */
export {
  clamp,
  clamp255,
  s100,
  WB_TEMPERATURES,
  whiteBalanceGains,
  luma,
} from './image-raw/part-01';
export type {
  WhiteBalancePreset,
  RawProfile,
  CurvePoint,
  GradeWheel,
  RawSettings,
  RawMask,
  RawPreset,
} from './image-raw/part-01';
export {
  finishPipeline,
  rawMaskAlpha,
  developRaw,
  decodeLayer,
  encodePng,
  developLayer,
} from './image-raw/part-02';
