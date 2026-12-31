import type { Board } from '@dockflow/lib/pcb/board/board-types';

export function netIdFor(board: Board, name: string): number {
  const existing = board.nets.find((net) => net.name === name);
  if (existing) return existing.id;
  const id = Math.max(0, ...board.nets.map((net) => net.id)) + 1;
  board.nets.push({ id, name });
  return id;
}
