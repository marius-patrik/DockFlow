/**
 * KiCad footprint editor engine (slice 13, .agents/requirements/kicad-editor.md §4):
 * editable model over `.kicad_mod` definitions — SMD/QFN/BGA/through-hole
 * wizards (QFN exposed pad + thermal vias, BGA depopulation), pad arrays,
 * courtyard/silkscreen generators, import from board, copy between
 * libraries, `.pretty` export/import. Checker/IPC-7351/pin-pad mapping in
 * footprint-checks, tree/search in footprint-library-tree, pad table in
 * footprint-pad-table (all re-exported). Pure; server exposes
 * `kicad.footprint.*` (auto-MCP), panel renders the same model.
 * Dimensions mm, KiCad convention (x right, y down).
 */

export { applyPadTable } from './apply-pad-table';
export { checkFootprint } from './check-footprint';
export { footprintBounds } from './footprint-bounds';
export { applyPadArray } from './footprint-editor/apply-pad-array';
/** Split into declaration parts under ./footprint-editor/ so no single file is a god-file. */
export { bgaBallMap } from './footprint-editor/bga-ball-map';
export { builtinEditableFootprints } from './footprint-editor/builtin-editable-footprints';
export { copyFootprintToLibrary } from './footprint-editor/copy-footprint-to-library';
export { createFootprint } from './footprint-editor/create-footprint';
export { depopulateBalls } from './footprint-editor/depopulate-balls';
export { editableFromBoardFootprint } from './footprint-editor/editable-from-board-footprint';
export { exportFootprint } from './footprint-editor/export-footprint';
export { exportFootprintLibrary } from './footprint-editor/export-footprint-library';
export type {
  EditableFootprint,
  EditorPad,
  PadShape,
  PadType,
} from './footprint-editor/footprint-editor-types';
export { PAD_SHAPES, PAD_TYPES } from './footprint-editor/footprint-editor-types';
export { footprintFromBoardInstance } from './footprint-editor/footprint-from-board-instance';
export { generateCourtyard } from './footprint-editor/generate-courtyard';
export { generateSilkscreen } from './footprint-editor/generate-silkscreen';
export { importFootprint } from './footprint-editor/import-footprint';
export { importFootprintLibrary } from './footprint-editor/import-footprint-library';
export { padArrayPads } from './footprint-editor/pad-array-pads';
export { polarityMarker } from './footprint-editor/polarity-marker';
export { wizardFootprint } from './footprint-editor/wizard-footprint';
export { footprintLibraryTree } from './footprint-library-tree';
export { ipc7351Name } from './ipc7351-name';
export { padTableTsv } from './pad-table-tsv';
export { pinPadMapping } from './pin-pad-mapping';
export { searchFootprints } from './search-footprints';
