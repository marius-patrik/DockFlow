import { checkFootprint } from '@dockflow/plugin-pcb/functions/check-footprint';
import { ipc7351Name } from '@dockflow/plugin-pcb/functions/ipc7351-name';
import { padTableTsv } from '@dockflow/plugin-pcb/functions/pad-table-tsv';
import { pinPadMapping } from '@dockflow/plugin-pcb/functions/pin-pad-mapping';
import { searchFootprints } from '@dockflow/plugin-pcb/functions/search-footprints';
/**
 * KiCad footprint editor engine (slice 13, .agents/plans/kicad-editor.md §4):
 * editable model over `.kicad_mod` definitions — SMD/QFN/BGA/through-hole
 * wizards (QFN exposed pad + thermal vias, BGA depopulation), pad arrays,
 * courtyard/silkscreen generators, import from board, copy between
 * libraries, `.pretty` export/import. Checker/IPC-7351/pin-pad mapping in
 * footprint-checks, tree/search in footprint-library-tree, pad table in
 * footprint-pad-table (all re-exported). Pure; server exposes
 * `kicad.footprint.*` (auto-MCP), panel renders the same model.
 * Dimensions mm, KiCad convention (x right, y down).
 */

export { footprintBounds } from '@dockflow/plugin-pcb/functions/footprint-bounds';
export {
  checkFootprint,
  ipc7351Name,
  pinPadMapping,
} from '@dockflow/plugin-pcb/functions/footprint-checks';
export type {
  EditableFootprint,
  EditorPad,
  PadShape,
  PadType,
} from '@dockflow/plugin-pcb/functions/footprint-editor/part-01';
/** Split into declaration parts under ./footprint-editor/ so no single file is a god-file. */
export {
  bgaBallMap,
  createFootprint,
  depopulateBalls,
  editableFromBoardFootprint,
  generateCourtyard,
  generateSilkscreen,
  PAD_SHAPES,
  PAD_TYPES,
  polarityMarker,
  wizardFootprint,
} from '@dockflow/plugin-pcb/functions/footprint-editor/part-01';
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
} from '@dockflow/plugin-pcb/functions/footprint-editor/part-02';
export {
  footprintLibraryTree,
  searchFootprints,
} from '@dockflow/plugin-pcb/functions/footprint-library-tree';
export {
  applyPadTable,
  padTableTsv,
} from '@dockflow/plugin-pcb/functions/footprint-pad-table';
