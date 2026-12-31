import type { Board, FootprintInstance } from './board';
import type { PlacedSymbol } from './schematic';

export function matchFootprint(
  board: Board,
  symbol: PlacedSymbol,
  matchBy: 'reference' | 'path',
  claimed: Set<string>,
): FootprintInstance | undefined {
  if (matchBy === 'path') {
    const byPath = board.footprints.find(
      (fp) => fp.symbolPath === `/${symbol.uuid}` && !claimed.has(fp.uuid),
    );
    if (byPath) return byPath;
  }
  return board.footprints.find((fp) => fp.reference === symbol.reference && !claimed.has(fp.uuid));
}
