/**
 * Symbol library model + built-in starter library (slice 1).
 * Coordinates are KiCad millimetres, Y up, pin at connection point.
 * Graphics are primitives the canvas renderer draws directly; the same
 * definitions serialise into `(lib_symbols ...)` / `.kicad_sym`.
 */

export type {
  PinElectricalType,
  SymbolDef,
  SymbolGraphic,
  SymbolPin,
} from './symbol-library/part-01';
/** Split into declaration parts under ./symbol-library/ so no single file is a god-file. */
export {
  symbolBodyStyles,
  symbolGraphicsFor,
  symbolPinsFor,
  symbolUnitCount,
} from './symbol-library/part-01';
export {
  BUILTIN_SYMBOLS,
  parseSymbolDef,
  parseSymbolLibrary,
  searchSymbols,
  symbolDefToSexpr,
} from './symbol-library/part-02';
