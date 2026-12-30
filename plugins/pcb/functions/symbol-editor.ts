/**
 * Symbol editor engine (slice 12, parity §3): editable symbol model over
 * the slice-1 `SymbolDef`, derived symbols, DIP/QFP/BGA wizards, pin-table
 * TSV bulk editing, datasheet pin-list import, KLC-style checker, library
 * tree/search, fields table, and copy/export between libraries.
 * Coordinates are KiCad millimetres, Y up, 1.27 mm grid.
 */

export { applyPinTable } from './symbol-editor/apply-pin-table';
/** Split into declaration parts under ./symbol-editor/ so no single file is a god-file. */
export { bgaRowLetter } from './symbol-editor/bga-row-letter';
export { builtinEditableSymbols } from './symbol-editor/builtin-editable-symbols';
export { checkSymbol } from './symbol-editor/check-symbol';
export { copySymbolToLibrary } from './symbol-editor/copy-symbol-to-library';
export { createSymbol } from './symbol-editor/create-symbol';
export { deriveSymbol } from './symbol-editor/derive-symbol';
export { editableFromDef } from './symbol-editor/editable-from-def';
export { exportSymbolLibrary } from './symbol-editor/export-symbol-library';
export { fieldsTable } from './symbol-editor/fields-table';
export { importSymbolLibrary } from './symbol-editor/import-symbol-library';
export { libraryTree } from './symbol-editor/library-tree';
export { parsePinList } from './symbol-editor/parse-pin-list';
export { pinTableTsv } from './symbol-editor/pin-table-tsv';
export { resolveSymbol } from './symbol-editor/resolve-symbol';
export { searchLibrary } from './symbol-editor/search-library';
export { sortPins } from './symbol-editor/sort-pins';
export { symbolBounds } from './symbol-editor/symbol-bounds';
export type { EditableSymbol } from './symbol-editor/symbol-editor-types';
export { symbolFromPinList } from './symbol-editor/symbol-from-pin-list';
export { unitPins } from './symbol-editor/unit-pins';
export { wizardSymbol } from './symbol-editor/wizard-symbol';
