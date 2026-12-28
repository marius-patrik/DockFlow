/**
 * Slice 16 pure logic: options bar & tool behaviour (§30) and dialogs &
 * workspaces detail (§31).
 *
 * §30: every tool's options bar is data — a catalogue of fields
 * (toggle/select/number/text/colour) with Photoshop defaults — so the
 * panel renders any tool's bar generically, options persist per tool
 * across documents/sessions, and reset restores defaults. Behaviour
 * maths that the options drive (selection operations, crop ratio +
 * straighten, brush pressure/smoothing/symmetry, align/distribute,
 * zoom fit/fill/print-size, slice dimensions) lives here as pure
 * functions shared by panel, server and agents (auto-MCP).
 *
 * §31: every dialog/workspace is catalogued with its fields, preview
 * behaviour, commit/cancel semantics and an honest available/status
 * flag (backed by a real procedure/panel surface vs stated status).
 * Dialog sessions are a pure state machine (open → edit → commit /
 * cancel / reset, dirty tracking); the Preset Manager operations
 * (load/append/replace/save/reset/rename/delete per type), the
 * Image Size live file-size estimate, and missing-fonts/links/
 * profile-mismatch batch resolution are pure engines.
 *
 * No profile special cases: this is the Image panel's Photoshop-shaped
 * surface inside the shell customisation layer, exactly like §22–§29.
 */

/** Split into declaration parts under ./image-options/ so no single file is a god-file. */
export type { OptionFieldKind, ToolOptionField, ToolOptionsDef } from './image-options/part-01';
export { TOOL_OPTIONS_CATALOGUE } from './image-options/part-02';
export type {
  DialogDef,
  DialogSession,
  Rect,
  ToolOptionsState,
  ToolOptionValues,
} from './image-options/part-03';
export {
  alignRects,
  brushDynamics,
  CROP_RATIO_PRESETS,
  combineSelectionMask,
  cropRectForRatio,
  DIALOG_CATALOGUE,
  defaultToolOptions,
  diffToolOptions,
  distributeRects,
  normalizeOptionValue,
  normalizeToolOptionsState,
  openDialog,
  resetToolOptions,
  searchDialogs,
  searchToolOptions,
  sliceRect,
  smoothStrokePoints,
  straightenAngle,
  symmetryPoints,
  toolOptionsDef,
  zoomScale,
} from './image-options/part-03';
export type {
  MissingResource,
  PresetItem,
  PresetLibrary,
  PresetType,
  ResolutionDecision,
} from './image-options/part-04';
export {
  dialogCancel,
  dialogCommit,
  dialogDirty,
  dialogEdit,
  dialogReset,
  emptyPresetLibrary,
  imageSizeEstimate,
  normalizePresetLibrary,
  PRESET_TYPES,
  presetManagerOp,
  resolutionPlan,
} from './image-options/part-04';
