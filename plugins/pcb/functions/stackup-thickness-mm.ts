import type { BoardStackup } from './board-setup';

export function stackupThicknessMm(stackup: BoardStackup): number {
  return stackup.entries.reduce((sum, entry) => sum + entry.thicknessMm, 0);
}
