import type { Schematic } from '@dockflow/lib/pcb/schematic/schematic-types';

/**
 * References used by more than one package. Units of one multi-unit
 * package share a reference legitimately (U1A/U1B); the same unit twice,
 * or one reference across different library symbols, is a duplicate.
 */
export function duplicateReferences(schematic: Schematic): string[] {
  const byReference = new Map<string, { libIds: Set<string>; units: Map<number, number> }>();
  for (const placed of schematic.symbols) {
    if (placed.reference.startsWith('#')) continue;
    let entry = byReference.get(placed.reference);
    if (!entry) {
      entry = { libIds: new Set(), units: new Map() };
      byReference.set(placed.reference, entry);
    }
    entry.libIds.add(placed.libId);
    const unit = placed.unit ?? 1;
    entry.units.set(unit, (entry.units.get(unit) ?? 0) + 1);
  }
  return [...byReference.entries()]
    .filter(([, entry]) => entry.libIds.size > 1 || [...entry.units.values()].some((n) => n > 1))
    .map(([reference]) => reference);
}
