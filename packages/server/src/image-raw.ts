/**
 * Image slice 7: Camera Raw develop + HDR / panorama / focus-stack merges
 * (.agents/requirements/photoshop-editor.md §8 slice 7). Pure server pixel work over
 * raw RGBA buffers with the existing sharp stack — no new dependencies.
 * Develop settings are stored on the layer next to the untouched source
 * PNG, so re-editing sliders re-renders from source (non-destructive,
 * smart-object style). Merges align by integer shift search and blend
 * deterministically; every procedure auto-exposes as an MCP tool.
 */

export { developFloatRadiance } from './image-raw/develop-float-radiance';
export type {
  RawMask,
  RawPreset,
  RawProfile,
  RawSettings,
  WhiteBalancePreset,
} from './image-raw/part-01';
/** Split into declaration parts under ./image-raw/ so no single file is a god-file. */
export {
  clamp,
  clamp255,
  luma,
  s100,
  whiteBalanceGains,
} from './image-raw/part-01';
export {
  decodeLayer,
  developLayer,
  developRaw,
  encodePng,
  finishPipeline,
  rawMaskAlpha,
} from './image-raw/part-02';
