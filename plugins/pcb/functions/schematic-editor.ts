/**
 * Schematic editor depth engine (slice 26, .agents/requirements/kicad-schematic-editor.md):
 * item bounds, box selection with kind filter, find/replace, block
 * operations, align/distribute, inspector model, net highlight, view
 * fitting and named undo history. Pure functions over the schematic
 * document; the panel and the `kicad.schematicEditor.*` procedures
 * (auto-MCP) share this engine.
 */

/** Split into declaration parts under ./schematic-editor/ so no single file is a god-file. */
export { alignSelection } from './schematic-editor/align-selection';
export { applyInspectorEdit } from './schematic-editor/apply-inspector-edit';
export { boxSelect } from './schematic-editor/box-select';
export { clampScale } from './schematic-editor/clamp-scale';
export { copySelection } from './schematic-editor/copy-selection';
export { deleteSelection } from './schematic-editor/delete-selection';
export { distributeSelection } from './schematic-editor/distribute-selection';
export { emptyHistory } from './schematic-editor/empty-history';
export { findInSchematic } from './schematic-editor/find-in-schematic';
export { fitView } from './schematic-editor/fit-view';
export { gridSnapPoint } from './schematic-editor/grid-snap-point';
export { historyState } from './schematic-editor/history-state';
export { inspectItem } from './schematic-editor/inspect-item';
export { mirrorSelection } from './schematic-editor/mirror-selection';
export { moveSelection } from './schematic-editor/move-selection';
export { netHighlight } from './schematic-editor/net-highlight';
export { normalizeSelectionFilter } from './schematic-editor/normalize-selection-filter';
export { pushHistory } from './schematic-editor/push-history';
export { redoHistory } from './schematic-editor/redo-history';
export { replaceFieldValues } from './schematic-editor/replace-field-values';
export { rotateSelection } from './schematic-editor/rotate-selection';
export { schematicBounds } from './schematic-editor/schematic-bounds';
export type { SchematicItemKind } from './schematic-editor/schematic-editor-types';
export { schematicItems } from './schematic-editor/schematic-items';
export type {
  SchematicHistory,
  SchematicView,
} from './schematic-editor/schematic-view';
export { selectionCentre } from './schematic-editor/selection-centre';
export { undoHistory } from './schematic-editor/undo-history';
export { zoomPreset } from './schematic-editor/zoom-preset';
