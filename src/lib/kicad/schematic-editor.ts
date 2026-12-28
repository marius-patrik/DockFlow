/**
 * Schematic editor depth engine (slice 26, docs/plans/kicad-schematic-editor.md):
 * item bounds, box selection with kind filter, find/replace, block
 * operations, align/distribute, inspector model, net highlight, view
 * fitting and named undo history. Pure functions over the schematic
 * document; the panel and the `kicad.schematicEditor.*` procedures
 * (auto-MCP) share this engine.
 */

export type {
  AlignMode,
  Bounds,
  CopyResult,
  FindHit,
  InspectorEditResult,
  InspectorRow,
  ReplaceResult,
  SchematicItem,
  SchematicItemKind,
} from './schematic-editor/part-01';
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
  SCHEMATIC_ITEM_KINDS,
  schematicBounds,
  schematicItems,
  selectionCentre,
  symbolBounds,
} from './schematic-editor/part-01';
export type {
  HistoryStep,
  NetHighlight,
  SchematicHistory,
  SchematicView,
} from './schematic-editor/part-02';
export {
  applyInspectorEdit,
  clampScale,
  emptyHistory,
  fitView,
  gridSnapPoint,
  HISTORY_CAP,
  historyState,
  MAX_SCALE,
  MIN_SCALE,
  netHighlight,
  pushHistory,
  redoHistory,
  undoHistory,
  zoomPreset,
} from './schematic-editor/part-02';
