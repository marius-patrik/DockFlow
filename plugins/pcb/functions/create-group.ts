import type { Board, BoardGroup } from './board';
import { itemUuids } from './placement-depth-item-uuids';
import { newUuid } from './schematic';

export function createGroup(
  board: Board,
  name: string,
  members: string[],
): { board: Board; group: BoardGroup } {
  const known = itemUuids(board);
  const unique = [...new Set(members)].filter((uuid) => known.has(uuid));
  if (unique.length === 0) throw new Error('group needs at least one known member');
  const group: BoardGroup = {
    uuid: newUuid(),
    name: name.trim() || `Group ${(board.groups ?? []).length + 1}`,
    members: unique,
  };
  return { board: { ...board, groups: [...(board.groups ?? []), group] }, group };
}
