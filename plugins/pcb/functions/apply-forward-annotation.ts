import { type Board, instantiateFootprint, netIdFor } from './board';
import { boardSymbols } from './board-symbols';
import type { ForwardOptions, SyncReport } from './board-sync';
import { matchFootprint } from './board-sync-match-footprint';
import { padNetNames } from './board-sync-pad-net-names';
import { planForwardAnnotation } from './plan-forward-annotation';
import type { Schematic } from './schematic';

/** Forward annotation: schematic → board, placement/routing preserved. */
export function applyForwardAnnotation(
  board: Board,
  schematic: Schematic,
  options: ForwardOptions = {},
): { board: Board; report: SyncReport } {
  const matchBy = options.matchBy ?? 'reference';
  const reassign = options.reassignFootprints ?? true;
  const deleteExtra = options.deleteExtraFootprints ?? true;
  const report = planForwardAnnotation(board, schematic, options);
  const next: Board = structuredClone(board);
  next.preserved = board.preserved;
  const { wanted } = boardSymbols(schematic);
  const padNet = padNetNames(schematic);
  const claimed = new Set<string>();
  let slot = next.footprints.length;
  for (const symbol of wanted) {
    let footprint = matchFootprint(next, symbol, matchBy, claimed);
    if (!footprint) {
      footprint = instantiateFootprint(
        symbol.footprint,
        symbol.reference,
        symbol.value,
        20 + (slot % 8) * 12,
        20 + Math.floor(slot / 8) * 12,
      );
      slot++;
      next.footprints.push(footprint);
    } else {
      if (reassign && footprint.libId !== symbol.footprint) {
        const fresh = instantiateFootprint(
          symbol.footprint,
          symbol.reference,
          symbol.value,
          footprint.x,
          footprint.y,
        );
        footprint.libId = fresh.libId;
        footprint.pads = fresh.pads;
        footprint.courtyardWidth = fresh.courtyardWidth;
        footprint.courtyardHeight = fresh.courtyardHeight;
      }
      footprint.reference = symbol.reference;
      footprint.value = symbol.value;
    }
    footprint.symbolPath = `/${symbol.uuid}`;
    claimed.add(footprint.uuid);
    for (const pad of footprint.pads) {
      const name = padNet.get(`${symbol.reference}.${pad.number}`);
      pad.netId = name ? netIdFor(next, name) : 0;
    }
  }
  if (deleteExtra)
    next.footprints = next.footprints.filter((fp) => claimed.has(fp.uuid) || fp.locked);
  return { board: next, report };
}
