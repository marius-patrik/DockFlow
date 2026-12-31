import type { Board } from './board';
import { boardItems } from './board-items';
import type { FindHit } from './board-navigation';
import { boundsOf } from './board-navigation-bounds-of';
import { centreOf } from './board-navigation-centre-of';

const fold = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Find footprint / net / text / zone, ranked exact > prefix > substring. */
export function findOnBoard(board: Board, query: string, cap = 100): FindHit[] {
  const q = fold(query.trim());
  if (!q) return [];
  const items = boardItems(board);
  const hits: FindHit[] = [];
  const rankOf = (label: string) => {
    const folded = fold(label);
    if (folded === q) return 0;
    if (folded.startsWith(q)) return 1;
    if (folded.includes(q)) return 2;
    return -1;
  };
  for (const fp of board.footprints) {
    const rank = Math.min(
      ...[fp.reference, fp.value, fp.libId].map((s) => {
        const r = rankOf(s);
        return r < 0 ? 99 : r;
      }),
    );
    if (rank > 2) continue;
    const item = items.find((i) => i.uuid === fp.uuid);
    if (!item) continue;
    hits.push({
      kind: 'footprint',
      label: fp.reference,
      detail: `${fp.value} · ${fp.libId}`,
      uuid: fp.uuid,
      centre: item.centre,
      bounds: item.bounds,
      rank,
    });
  }
  for (const net of board.nets) {
    if (!net.name) continue;
    const rank = rankOf(net.name);
    if (rank < 0) continue;
    const members = items.filter((i) => i.netId === net.id);
    const bounds = members.length
      ? boundsOf(
          members.flatMap(
            (i) =>
              [
                [i.bounds.minX, i.bounds.minY],
                [i.bounds.maxX, i.bounds.maxY],
              ] as Array<[number, number]>,
          ),
        )
      : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    hits.push({
      kind: 'net',
      label: net.name,
      detail: `${members.length} items`,
      netId: net.id,
      centre: centreOf(bounds),
      bounds,
      rank,
    });
  }
  for (const item of items) {
    if (item.kind !== 'text' && item.kind !== 'zone') continue;
    const rank = rankOf(item.label);
    if (rank < 0) continue;
    hits.push({
      kind: item.kind,
      label: item.label,
      detail: item.layer,
      uuid: item.uuid,
      ...(item.netId !== undefined ? { netId: item.netId } : {}),
      centre: item.centre,
      bounds: item.bounds,
      rank,
    });
  }
  return hits
    .sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label))
    .slice(0, Math.max(1, Math.min(cap, 500)));
}
