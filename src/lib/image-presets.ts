/**
 * Slice 17: presets & content libraries (§32).
 *
 * Built-in preset sets for every Photoshop preset type (brushes,
 * swatches, gradients, patterns, styles, shapes, tool presets, action
 * sets, workspaces, contours, colour lookup, camera raw, skies,
 * artboard/device and new-document presets) as real data payloads the
 * existing engines consume — brush dynamics, gradient stops, layer
 * style effects, action steps, LUT grades, raw settings, document
 * specs. User presets live in groups/folders with reorder, search
 * across every type (diacritics-folded), thumbnail descriptors at
 * four sizes, and a versioned JSON file container for export/import
 * (Adobe-binary .abr/.grd/.pat/.tpl/.csh remain status-only, as in
 * §26). Sample images are procedural SVG scenes the server renders
 * to real documents; tutorials are in-app step lists with honest
 * file status. Pure logic only — persistence is the server's job.
 */

export type { PresetContentItem, PresetContentType, PresetSet } from './image-presets/part-01';
/** Split into declaration parts under ./image-presets/ so no single file is a god-file. */
export { PRESET_CONTENT_TYPES } from './image-presets/part-01';
export { BUILTIN_PRESET_SETS } from './image-presets/part-02';
export type {
  PresetContentOp,
  PresetContentState,
  PresetSearchHit,
  PresetThumbnail,
  SampleImage,
  ThumbnailSize,
  UserPresetItem,
} from './image-presets/part-03';
export {
  BUILTIN_PRESET_ITEMS,
  exportPresetFile,
  importPresetFile,
  normalizePresetContentState,
  PRESET_FILE_FORMAT,
  presetApplyPlan,
  presetCatalogueSummary,
  presetContentOp,
  presetThumbnail,
  SAMPLE_IMAGES,
  searchPresets,
  THUMBNAIL_SIZES,
} from './image-presets/part-03';
export type { Tutorial } from './image-presets/part-04';
export { sampleSvg, TUTORIALS } from './image-presets/part-04';
