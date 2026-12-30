/**
 * Symbol library model + built-in starter library (slice 1).
 * Coordinates are KiCad millimetres, Y up, pin at connection point.
 * Graphics are primitives the canvas renderer draws directly; the same
 * definitions serialise into `(lib_symbols ...)` / `.kicad_sym`.
 */

export { BUILTIN_SYMBOLS } from './symbol-library/builtin-symbols';
export { parseSymbolDef } from './symbol-library/parse-symbol-def';
export { parseSymbolLibrary } from './symbol-library/parse-symbol-library';
export { searchSymbols } from './symbol-library/search-symbols';
/** Split into declaration parts under ./symbol-library/ so no single file is a god-file. */
export { symbolBodyStyles } from './symbol-library/symbol-body-styles';
export { symbolDefToSexpr } from './symbol-library/symbol-def-to-sexpr';
export { symbolGraphicsFor } from './symbol-library/symbol-graphics-for';
export type {
  PinElectricalType,
  SymbolDef,
  SymbolGraphic,
  SymbolPin,
} from './symbol-library/symbol-library-types';
export { symbolPinsFor } from './symbol-library/symbol-pins-for';
export { symbolUnitCount } from './symbol-library/symbol-unit-count';
