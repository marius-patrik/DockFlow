import type { Board, FootprintInstance } from './board';
import type { PlacedSymbol } from './schematic';

export function footprintForSymbol(
  board: Board,
  symbol: PlacedSymbol,
): FootprintInstance | undefined {
  return (
    board.footprints.find((fp) => fp.symbolPath === `/${symbol.uuid}`) ??
    board.footprints.find((fp) => fp.reference === symbol.reference)
  );
}
