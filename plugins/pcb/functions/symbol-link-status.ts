import type { Schematic } from './schematic';
import type { SymbolLinkStatus } from './schematic-symbols';
import { defFingerprint } from './schematic-symbols-def-fingerprint';
import { BUILTIN_SYMBOLS, type SymbolDef } from './symbol-library';

/** Library link status per placed symbol vs the supplied library. */
export function symbolLinkStatus(
  schematic: Schematic,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
): SymbolLinkStatus[] {
  return schematic.symbols.map((placed) => {
    const embedded = schematic.embeddedSymbols.find((entry) => entry.libId === placed.libId);
    const current = library.find((entry) => entry.libId === placed.libId);
    const status: SymbolLinkStatus['status'] = !current
      ? embedded
        ? 'embedded-only'
        : 'missing'
      : embedded && defFingerprint(embedded) !== defFingerprint(current)
        ? 'changed'
        : 'current';
    return { uuid: placed.uuid, reference: placed.reference, libId: placed.libId, status };
  });
}
