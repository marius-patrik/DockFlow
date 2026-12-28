/**
 * KiCad footprint editor engine (slice 13, docs/plans/kicad-editor.md §4):
 * editable model over `.kicad_mod` definitions — SMD/QFN/BGA/through-hole
 * wizards (QFN exposed pad + thermal vias, BGA depopulation), pad arrays,
 * courtyard/silkscreen generators, import from board, copy between
 * libraries, `.pretty` export/import. Checker/IPC-7351/pin-pad mapping in
 * footprint-checks, tree/search in footprint-library-tree, pad table in
 * footprint-pad-table (all re-exported). Pure; server exposes
 * `kicad.footprint.*` (auto-MCP), panel renders the same model.
 * Dimensions mm, KiCad convention (x right, y down).
 */

export { footprintBounds } from './footprint-bounds';
export {
  checkFootprint,
  ipc7351Name,
  pinPadMapping,
} from './footprint-checks';
export type {
  CreateFootprintOptions,
  EditableFootprint,
  EditorPad,
  FootprintWizardKind,
  FootprintWizardOptions,
  PadArrayOptions,
  PadShape,
  PadType,
} from './footprint-editor/part-01';
/** Split into declaration parts under ./footprint-editor/ so no single file is a god-file. */
export {
  bgaBallMap,
  createFootprint,
  defFromEditable,
  depopulateBalls,
  editableFromBoardFootprint,
  editableFromDef,
  generateCourtyard,
  generateSilkscreen,
  PAD_SHAPES,
  PAD_TYPES,
  polarityMarker,
  wizardFootprint,
} from './footprint-editor/part-01';
export {
  applyPadArray,
  builtinEditableFootprints,
  copyFootprintToLibrary,
  exportFootprint,
  exportFootprintLibrary,
  footprintFromBoardInstance,
  importFootprint,
  importFootprintLibrary,
  padArrayPads,
} from './footprint-editor/part-02';
export {
  footprintLibraryTree,
  searchFootprints,
} from './footprint-library-tree';
export { applyPadTable, padTableTsv } from './footprint-pad-table';
