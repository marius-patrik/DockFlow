/**
 * Symbol library model + built-in starter library (slice 1).
 * Coordinates are KiCad millimetres, Y up, pin at connection point.
 * Graphics are primitives the canvas renderer draws directly; the same
 * definitions serialise into `(lib_symbols ...)` / `.kicad_sym`.
 */

/** Split into declaration parts under ./symbol-library/ so no single file is a god-file. */
export {
  symbolUnitCount,
  symbolBodyStyles,
  symbolPinsFor,
  symbolGraphicsFor,
} from './symbol-library/part-01';
export type {
  PinElectricalType,
  SymbolPin,
  SymbolGraphic,
  SymbolDef,
} from './symbol-library/part-01';
export {
  BUILTIN_SYMBOLS,
  searchSymbols,
  parseSymbolLibrary,
  parseSymbolDef,
  symbolDefToSexpr,
} from './symbol-library/part-02';
