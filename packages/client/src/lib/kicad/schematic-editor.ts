/**
 * Schematic editor depth engine (slice 26, .agents/requirements/kicad-schematic-editor.md):
 * item bounds, box selection with kind filter, find/replace, block
 * operations, align/distribute, inspector model, net highlight, view
 * fitting and named undo history. Pure functions over the schematic
 * document; the panel and the `kicad.schematicEditor.*` procedures
 * (auto-MCP) share this engine.
 */

export type { SchematicItemKind } from '@dockflow/plugin-pcb/functions/schematic-editor/part-01';
/** Split into declaration parts under ./schematic-editor/ so no single file is a god-file. */
export {
  alignSelection,
  boxSelect,
  copySelection,
  deleteSelection,
  distributeSelection,
  findInSchematic,
  inspectItem,
  mirrorSelection,
  moveSelection,
  normalizeSelectionFilter,
  replaceFieldValues,
  rotateSelection,
  schematicBounds,
  schematicItems,
  selectionCentre,
} from '@dockflow/plugin-pcb/functions/schematic-editor/part-01';
export type {
  SchematicHistory,
  SchematicView,
} from '@dockflow/plugin-pcb/functions/schematic-editor/part-02';
export {
  applyInspectorEdit,
  clampScale,
  emptyHistory,
  fitView,
  gridSnapPoint,
  historyState,
  netHighlight,
  pushHistory,
  redoHistory,
  undoHistory,
  zoomPreset,
} from '@dockflow/plugin-pcb/functions/schematic-editor/part-02';
