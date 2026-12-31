/**
 * Symbol library model + built-in starter library (slice 1).
 * Coordinates are KiCad millimetres, Y up, pin at connection point.
 * Graphics are primitives the canvas renderer draws directly; the same
 * definitions serialise into `(lib_symbols ...)` / `.kicad_sym`.
 */

export { BUILTIN_SYMBOLS } from '@dockflow/lib/pcb/symbol-library/builtin-symbols';
export { parseSymbolDef } from '@dockflow/lib/pcb/symbol-library/parse-symbol-def';
export { parseSymbolLibrary } from '@dockflow/lib/pcb/symbol-library/parse-symbol-library';
export { searchSymbols } from '@dockflow/lib/pcb/symbol-library/search-symbols';
/** Split into declaration parts under ./symbol-library/ so no single file is a god-file. */
export { symbolBodyStyles } from '@dockflow/lib/pcb/symbol-library/symbol-body-styles';
export { symbolDefToSexpr } from '@dockflow/lib/pcb/symbol-library/symbol-def-to-sexpr';
export { symbolGraphicsFor } from '@dockflow/lib/pcb/symbol-library/symbol-graphics-for';
export type {
  PinElectricalType,
  SymbolDef,
  SymbolGraphic,
  SymbolPin,
} from '@dockflow/lib/pcb/symbol-library/symbol-library-types';
export { symbolPinsFor } from '@dockflow/lib/pcb/symbol-library/symbol-pins-for';
export { symbolUnitCount } from '@dockflow/lib/pcb/symbol-library/symbol-unit-count';
