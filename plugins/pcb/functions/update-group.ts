import type { Board, BoardGroup } from './board';
import { groupOf } from './placement-depth-group-of';
import { itemUuids } from './placement-depth-item-uuids';

export function updateGroup(
  board: Board,
  groupUuid: string,
  patch: { name?: string | undefined; members?: string[] | undefined },
): { board: Board; group: BoardGroup } {
  const group = groupOf(board, groupUuid);
  const known = itemUuids(board);
  const next: BoardGroup = {
    ...group,
    ...(patch.name === undefined ? {} : { name: patch.name.trim() || group.name }),
    ...(patch.members === undefined
      ? {}
      : { members: [...new Set(patch.members)].filter((uuid) => known.has(uuid)) }),
  };
  return {
    board: {
      ...board,
      groups: (board.groups ?? []).map((entry) => (entry.uuid === groupUuid ? next : entry)),
    },
    group: next,
  };
}
