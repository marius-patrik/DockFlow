import type { Schematic } from '../schematic';
import type { Board } from './board-types';
import { emptyBoard } from './empty-board';
import { updateBoardFromSchematic } from './update-board-from-schematic';

export function boardFromSchematic(schematic: Schematic): Board {
  return updateBoardFromSchematic(emptyBoard(), schematic).board;
}
