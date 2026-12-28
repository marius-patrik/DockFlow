/**
 * Symbol editor engine (slice 12, parity §3): editable symbol model over
 * the slice-1 `SymbolDef`, derived symbols, DIP/QFP/BGA wizards, pin-table
 * TSV bulk editing, datasheet pin-list import, KLC-style checker, library
 * tree/search, fields table, and copy/export between libraries.
 * Coordinates are KiCad millimetres, Y up, 1.27 mm grid.
 */

/** Split into declaration parts under ./symbol-editor/ so no single file is a god-file. */
export {
  PIN_ELECTRICAL_TYPES,
  PIN_GRAPHIC_STYLES,
  defaultFields,
  editableFromDef,
  defFromEditable,
  createSymbol,
  assignPinsToUnits,
  unitPins,
  bgaRowLetter,
  wizardSymbol,
  deriveSymbol,
  resolveSymbol,
  libraryTree,
  searchLibrary,
  builtinEditableSymbols,
  pinTableTsv,
} from './symbol-editor/part-01';
export type {
  PinGraphicStyle,
  PinAlternate,
  EditorPin,
  GraphicFill,
  GraphicStrokeStyle,
  EditorGraphic,
  SymbolField,
  EditableSymbol,
  CreateSymbolOptions,
  WizardKind,
  WizardOptions,
  LibraryTreeEntry,
} from './symbol-editor/part-01';
export {
  applyPinTable,
  sortPins,
  parsePinList,
  symbolFromPinList,
  checkSymbol,
  fieldsTable,
  copySymbolToLibrary,
  exportSymbolLibrary,
  importSymbolLibrary,
  symbolBounds,
} from './symbol-editor/part-02';
export type { ParsedPin, SymbolIssue, FieldsTableRow } from './symbol-editor/part-02';
