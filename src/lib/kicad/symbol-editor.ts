/**
 * Symbol editor engine (slice 12, parity §3): editable symbol model over
 * the slice-1 `SymbolDef`, derived symbols, DIP/QFP/BGA wizards, pin-table
 * TSV bulk editing, datasheet pin-list import, KLC-style checker, library
 * tree/search, fields table, and copy/export between libraries.
 * Coordinates are KiCad millimetres, Y up, 1.27 mm grid.
 */

export type {
  CreateSymbolOptions,
  EditableSymbol,
  EditorGraphic,
  EditorPin,
  GraphicFill,
  GraphicStrokeStyle,
  LibraryTreeEntry,
  PinAlternate,
  PinGraphicStyle,
  SymbolField,
  WizardKind,
  WizardOptions,
} from './symbol-editor/part-01';
/** Split into declaration parts under ./symbol-editor/ so no single file is a god-file. */
export {
  assignPinsToUnits,
  bgaRowLetter,
  builtinEditableSymbols,
  createSymbol,
  defaultFields,
  defFromEditable,
  deriveSymbol,
  editableFromDef,
  libraryTree,
  PIN_ELECTRICAL_TYPES,
  PIN_GRAPHIC_STYLES,
  pinTableTsv,
  resolveSymbol,
  searchLibrary,
  unitPins,
  wizardSymbol,
} from './symbol-editor/part-01';
export type { FieldsTableRow, ParsedPin, SymbolIssue } from './symbol-editor/part-02';
export {
  applyPinTable,
  checkSymbol,
  copySymbolToLibrary,
  exportSymbolLibrary,
  fieldsTable,
  importSymbolLibrary,
  parsePinList,
  sortPins,
  symbolBounds,
  symbolFromPinList,
} from './symbol-editor/part-02';
