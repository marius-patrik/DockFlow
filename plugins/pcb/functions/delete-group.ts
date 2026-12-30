import type { Board } from './board';
import { groupOf } from './placement-depth-group-of';

export function deleteGroup(board: Board, groupUuid: string): { board: Board } {
  groupOf(board, groupUuid);
  return { board: { ...board, groups: (board.groups ?? []).filter((g) => g.uuid !== groupUuid) } };
}
