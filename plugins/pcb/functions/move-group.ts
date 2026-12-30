import type { Board } from './board';
import type { GroupTransformResult } from './placement-depth';
import { groupOf } from './placement-depth-group-of';
import { round6 } from './placement-depth-round6';
import { transformBoardItems } from './placement-depth-transform-board-items';

/** Move every unlocked group member by the same delta. */
export function moveGroup(
  board: Board,
  groupUuid: string,
  dx: number,
  dy: number,
): GroupTransformResult {
  const group = groupOf(board, groupUuid);
  const result = transformBoardItems(
    board,
    new Set(group.members),
    ([x, y]) => [round6(x + dx), round6(y + dy)],
    0,
  );
  return { ...result, created: [] };
}
