import { type Board, netName } from './board';
import { boardSymbols } from './board-symbols';
import type { ForwardOptions, SyncReport } from './board-sync';
import { emptyReport } from './board-sync-empty-report';
import { matchFootprint } from './board-sync-match-footprint';
import { padNetNames } from './board-sync-pad-net-names';
import type { Schematic } from './schematic';

/** Change report for forward annotation, without mutating anything. */
export function planForwardAnnotation(
  board: Board,
  schematic: Schematic,
  options: ForwardOptions = {},
): SyncReport {
  const matchBy = options.matchBy ?? 'reference';
  const reassign = options.reassignFootprints ?? true;
  const deleteExtra = options.deleteExtraFootprints ?? true;
  const report = emptyReport();
  const { wanted, warnings } = boardSymbols(schematic);
  report.warnings.push(...warnings);
  const padNet = padNetNames(schematic);
  const claimed = new Set<string>();
  for (const symbol of wanted) {
    const footprint = matchFootprint(board, symbol, matchBy, claimed);
    if (!footprint) {
      report.added.push(symbol.reference);
      continue;
    }
    claimed.add(footprint.uuid);
    let touched = false;
    if (footprint.reference !== symbol.reference) {
      report.changed.push({
        reference: symbol.reference,
        field: 'reference',
        from: footprint.reference,
        to: symbol.reference,
      });
      touched = true;
    }
    if (footprint.value !== symbol.value) {
      report.changed.push({
        reference: symbol.reference,
        field: 'value',
        from: footprint.value,
        to: symbol.value,
      });
      touched = true;
    }
    if (footprint.libId !== symbol.footprint) {
      if (reassign) {
        report.changed.push({
          reference: symbol.reference,
          field: 'footprint',
          from: footprint.libId,
          to: symbol.footprint,
        });
        touched = true;
      } else {
        report.warnings.push(
          `${symbol.reference}: schematic footprint ${symbol.footprint} differs from placed ${footprint.libId} (reassign off, kept)`,
        );
      }
    }
    for (const pad of footprint.pads) {
      const wantedNet = padNet.get(`${symbol.reference}.${pad.number}`) ?? '';
      if (netName(board, pad.netId) !== wantedNet) {
        report.changed.push({
          reference: symbol.reference,
          field: 'net',
          from: `${pad.number}:${netName(board, pad.netId) || '—'}`,
          to: `${pad.number}:${wantedNet || '—'}`,
        });
        touched = true;
      }
    }
    if (!touched) report.unchanged.push(symbol.reference);
  }
  for (const footprint of board.footprints) {
    if (claimed.has(footprint.uuid)) continue;
    if (deleteExtra && !footprint.locked) report.removed.push(footprint.reference);
    else {
      report.keptExtra.push(footprint.reference);
      if (deleteExtra && footprint.locked)
        report.warnings.push(`${footprint.reference}: locked footprint kept (not in schematic)`);
    }
  }
  return report;
}
