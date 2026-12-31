import type { Board } from './board';
import type { BackOptions, SyncReport } from './board-sync';
import { emptyReport } from './board-sync-empty-report';
import type { Schematic } from './schematic';

/** Back-annotation: reference/value/footprint changes PCB → schematic. */
export function backAnnotate(
  board: Board,
  schematic: Schematic,
  options: BackOptions = {},
): { schematic: Schematic; report: SyncReport } {
  const report = emptyReport();
  const next: Schematic = structuredClone(schematic);
  next.preserved = schematic.preserved;
  const references = new Set(next.symbols.map((s) => s.reference));
  for (const footprint of board.footprints) {
    const symbol =
      next.symbols.find((s) => footprint.symbolPath === `/${s.uuid}`) ??
      next.symbols.find((s) => s.reference === footprint.reference);
    if (!symbol) {
      report.warnings.push(`${footprint.reference}: footprint has no schematic symbol`);
      continue;
    }
    let touched = false;
    if ((options.references ?? true) && footprint.reference !== symbol.reference) {
      if (references.has(footprint.reference)) {
        report.warnings.push(
          `${symbol.reference} → ${footprint.reference}: refused, reference already used in schematic`,
        );
      } else {
        report.changed.push({
          reference: footprint.reference,
          field: 'reference',
          from: symbol.reference,
          to: footprint.reference,
        });
        references.delete(symbol.reference);
        references.add(footprint.reference);
        for (const unit of next.symbols.filter((s) => s.uuid === symbol.uuid))
          unit.reference = footprint.reference;
        symbol.reference = footprint.reference;
        touched = true;
      }
    }
    if ((options.values ?? true) && footprint.value !== symbol.value) {
      report.changed.push({
        reference: symbol.reference,
        field: 'value',
        from: symbol.value,
        to: footprint.value,
      });
      symbol.value = footprint.value;
      touched = true;
    }
    if ((options.footprints ?? true) && footprint.libId !== symbol.footprint) {
      report.changed.push({
        reference: symbol.reference,
        field: 'footprint',
        from: symbol.footprint,
        to: footprint.libId,
      });
      symbol.footprint = footprint.libId;
      touched = true;
    }
    if (!touched) report.unchanged.push(symbol.reference);
  }
  return { schematic: next, report };
}
