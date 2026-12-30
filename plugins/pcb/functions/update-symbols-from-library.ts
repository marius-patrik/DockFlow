import { changeSymbol } from './change-symbol';
import type { Schematic } from './schematic';
import type { FieldMergeMode } from './schematic-symbols';
import { defFingerprint } from './schematic-symbols-def-fingerprint';
import { mergedFields } from './schematic-symbols-merged-fields';
import { BUILTIN_SYMBOLS, type SymbolDef } from './symbol-library';

/**
 * Update embedded definitions (and optionally fields) from the library,
 * for one placement or every symbol. Missing library symbols are
 * reported, never dropped.
 */
export function updateSymbolsFromLibrary(
  schematic: Schematic,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
  options: { uuid?: string | undefined; mode?: FieldMergeMode | undefined } = {},
): {
  schematic: Schematic;
  updated: string[];
  unchanged: string[];
  missing: string[];
} {
  const mode = options.mode ?? 'keep';
  const targets = schematic.symbols.filter(
    (symbol) => !options.uuid || symbol.uuid === options.uuid,
  );
  const updated: string[] = [];
  const unchanged: string[] = [];
  const missing: string[] = [];
  let next = schematic;
  for (const placed of targets) {
    const def = library.find((entry) => entry.libId === placed.libId);
    if (!def) {
      missing.push(placed.libId);
      continue;
    }
    const embedded = next.embeddedSymbols.find((entry) => entry.libId === def.libId);
    const fieldsDiffer =
      mode !== 'keep' &&
      JSON.stringify(mergedFields(placed, def, mode)) !==
        JSON.stringify({
          value: placed.value,
          footprint: placed.footprint,
          ...(placed.datasheet ? { datasheet: placed.datasheet } : {}),
          ...(placed.fields?.length ? { fields: placed.fields } : {}),
        });
    if (embedded && defFingerprint(embedded) === defFingerprint(def) && !fieldsDiffer) {
      unchanged.push(placed.libId);
      continue;
    }
    next = changeSymbol(next, placed.uuid, def, mode).schematic;
    updated.push(placed.libId);
  }
  return {
    schematic: next,
    updated: [...new Set(updated)],
    unchanged: [...new Set(unchanged)],
    missing: [...new Set(missing)],
  };
}
