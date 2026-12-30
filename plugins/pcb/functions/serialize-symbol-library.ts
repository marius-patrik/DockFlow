import { atom } from './atom';
import { list } from './list';
import { serializeSexpr } from './serialize-sexpr';
import { str } from './str';
import { type SymbolDef, symbolDefToSexpr } from './symbol-library';

export function serializeSymbolLibrary(symbols: SymbolDef[], generator = 'dockflow'): string {
  return `${serializeSexpr(
    list(
      atom('kicad_symbol_lib'),
      list(atom('version'), atom(20231120)),
      list(atom('generator'), str(generator)),
      list(atom('generator_version'), str('9.0')),
      ...symbols.map((def) => symbolDefToSexpr(def)),
    ),
  )}\n`;
}
