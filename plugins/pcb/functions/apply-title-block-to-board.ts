import { applyTitleBlockEdit } from './apply-title-block-edit';
import type { Board } from './board';
import type { TitleBlockEdit } from './project-home';
import { normalizePageSetup } from './schematic-graphics';

export function applyTitleBlockToBoard(board: Board, edit: TitleBlockEdit): Board {
  const current = board.pageSetup ?? normalizePageSetup(undefined);
  return { ...board, pageSetup: applyTitleBlockEdit(current, edit) };
}
