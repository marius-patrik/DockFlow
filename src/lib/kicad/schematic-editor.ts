/**
 * Schematic editor depth engine (slice 26, docs/plans/kicad-schematic-editor.md):
 * item bounds, box selection with kind filter, find/replace, block
 * operations, align/distribute, inspector model, net highlight, view
 * fitting and named undo history. Pure functions over the schematic
 * document; the panel and the `kicad.schematicEditor.*` procedures
 * (auto-MCP) share this engine.
 */

/** Split into declaration parts under ./schematic-editor/ so no single file is a god-file. */
export {
  SCHEMATIC_ITEM_KINDS,
  symbolBounds,
  schematicItems,
  schematicBounds,
  normalizeSelectionFilter,
  boxSelect,
  findInSchematic,
  replaceFieldValues,
  selectionCentre,
  moveSelection,
  rotateSelection,
  mirrorSelection,
  copySelection,
  deleteSelection,
  alignSelection,
  distributeSelection,
  inspectItem,
} from './schematic-editor/part-01';
export type {
  SchematicItemKind,
  Bounds,
  SchematicItem,
  FindHit,
  ReplaceResult,
  CopyResult,
  AlignMode,
  InspectorRow,
  InspectorEditResult,
} from './schematic-editor/part-01';
export {
  applyInspectorEdit,
  netHighlight,
  MIN_SCALE,
  MAX_SCALE,
  clampScale,
  fitView,
  zoomPreset,
  gridSnapPoint,
  HISTORY_CAP,
  emptyHistory,
  pushHistory,
  undoHistory,
  redoHistory,
  historyState,
} from './schematic-editor/part-02';
export type {
  NetHighlight,
  SchematicView,
  HistoryStep,
  SchematicHistory,
} from './schematic-editor/part-02';
