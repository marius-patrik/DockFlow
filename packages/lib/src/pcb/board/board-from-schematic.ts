import type { Board } from '@dockflow/lib/pcb/board/board-types';
import { emptyBoard } from '@dockflow/lib/pcb/board/empty-board';
import { updateBoardFromSchematic } from '@dockflow/lib/pcb/board/update-board-from-schematic';
import type { Schematic } from '@dockflow/lib/pcb/schematic';

export function boardFromSchematic(schematic: Schematic): Board {
  return updateBoardFromSchematic(emptyBoard(), schematic).board;
}
