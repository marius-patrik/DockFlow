import type { Board, BoardGroup } from './board';

export function groupOf(board: Board, groupUuid: string): BoardGroup {
  const group = (board.groups ?? []).find((entry) => entry.uuid === groupUuid);
  if (!group) throw new Error('group not found');
  return group;
}
