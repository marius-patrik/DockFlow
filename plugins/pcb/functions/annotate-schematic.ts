import { referencePrefix } from './reference-prefix';
import { type PlacedSymbol, type Schematic, symbolDefFor } from './schematic';
import { type AnnotateOptions, type AnnotationChange, REFERENCE_PATTERN } from './schematic-checks';
import { symbolUnitCount } from './symbol-library';

/**
 * Annotate references KiCad-style: power symbols (#…) are untouched,
 * multi-unit placements sharing a uuid keep one reference, numbering
 * follows sheet position, and kept references reserve their numbers.
 */
export function annotateSchematic(
  schematic: Schematic,
  options: AnnotateOptions = {},
): { schematic: Schematic; changes: AnnotationChange[] } {
  const scope = options.scope ?? 'all';
  const selected = new Set(options.selectedUuids ?? []);
  const inScope = (symbol: PlacedSymbol) =>
    !symbol.reference.startsWith('#') && (scope === 'all' || selected.has(symbol.uuid));
  const keep = (options.existing ?? 'keep') === 'keep';
  const fillGaps = options.fillGaps ?? true;

  const used = new Map<string, Set<number>>();
  const reserve = (reference: string) => {
    const match = REFERENCE_PATTERN.exec(reference);
    if (!match?.[2]) return;
    const prefix = match[1] as string;
    if (!used.has(prefix)) used.set(prefix, new Set());
    used.get(prefix)?.add(Number(match[2]));
  };
  for (const symbol of schematic.symbols) {
    if (!inScope(symbol) || (keep && !symbol.reference.includes('?'))) reserve(symbol.reference);
  }

  const ordered = schematic.symbols
    .filter(inScope)
    .filter((symbol) => !keep || symbol.reference.includes('?') || !/\d+$/.test(symbol.reference))
    .sort((a, b) =>
      options.order === 'y-then-x' ? a.y - b.y || a.x - b.x : a.x - b.x || a.y - b.y,
    );

  const assigned = new Map<string, string>();
  const packageReference = new Map<string, string>();
  const changes: AnnotationChange[] = [];
  for (const symbol of ordered) {
    if (assigned.has(symbol.uuid)) continue;
    // Units of one package (same library symbol + shared reference, any
    // unit) annotate as a single reference.
    const packageKey = `${symbol.libId}\u0000${symbol.reference}`;
    const shared = packageReference.get(packageKey);
    const def = symbolDefFor(schematic, symbol.libId);
    if (shared && def && symbolUnitCount(def) > 1) {
      assigned.set(symbol.uuid, shared);
      if (shared !== symbol.reference)
        changes.push({ uuid: symbol.uuid, from: symbol.reference, to: shared });
      continue;
    }
    const prefix =
      referencePrefix(symbol.reference) ||
      symbolDefFor(schematic, symbol.libId)?.referencePrefix ||
      'U';
    const taken = used.get(prefix) ?? new Set<number>();
    used.set(prefix, taken);
    let number = fillGaps ? 1 : Math.max(0, ...taken) + 1;
    while (taken.has(number)) number++;
    taken.add(number);
    const to = `${prefix}${number}`;
    assigned.set(symbol.uuid, to);
    if (!packageReference.has(packageKey)) packageReference.set(packageKey, to);
    if (to !== symbol.reference) changes.push({ uuid: symbol.uuid, from: symbol.reference, to });
  }

  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) =>
        assigned.has(symbol.uuid)
          ? { ...symbol, reference: assigned.get(symbol.uuid) as string }
          : symbol,
      ),
    },
    changes,
  };
}
