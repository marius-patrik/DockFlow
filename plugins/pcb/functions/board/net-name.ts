import type { Board } from './board-types';

export const netName = (board: Board, id: number) =>
  board.nets.find((net) => net.id === id)?.name ?? '';
