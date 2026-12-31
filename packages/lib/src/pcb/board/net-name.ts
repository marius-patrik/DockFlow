import type { Board } from '@dockflow/lib/pcb/board/board-types';

export const netName = (board: Board, id: number) =>
  board.nets.find((net) => net.id === id)?.name ?? '';
