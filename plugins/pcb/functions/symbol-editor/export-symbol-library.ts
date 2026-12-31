import { serializeSymbolLibrary } from '../serialize-symbol-library';
import { defFromEditable } from './def-from-editable';
import { resolveSymbol } from './resolve-symbol';
import type { EditableSymbol } from './symbol-editor-types';

/** Export symbols as a `.kicad_sym` library file (derived symbols resolved). */
export function exportSymbolLibrary(symbols: EditableSymbol[]): string {
  return serializeSymbolLibrary(
    symbols.map((symbol) => defFromEditable(resolveSymbol(symbol, symbols))),
  );
}
