import type { Board } from './board';
import type { GroupTransformResult, Point } from './placement-depth';
import { groupOf } from './placement-depth-group-of';
import { round6 } from './placement-depth-round6';
import { transformBoardItems } from './placement-depth-transform-board-items';

/** Rotate group members about their centroid (or a given centre). */
export function rotateGroup(
  board: Board,
  groupUuid: string,
  degrees: number,
  centre?: Point,
): GroupTransformResult {
  const group = groupOf(board, groupUuid);
  const members = new Set(group.members);
  const points: Point[] = [
    ...board.footprints.filter((fp) => members.has(fp.uuid)).map((fp) => [fp.x, fp.y] as Point),
    ...board.vias.filter((via) => members.has(via.uuid)).map((via) => [via.x, via.y] as Point),
    ...board.tracks
      .filter((track) => members.has(track.uuid))
      .flatMap((track) => [track.start, track.end]),
  ];
  if (points.length === 0) throw new Error('group has no movable geometry');
  const [cx, cy] = centre ?? [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ];
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const result = transformBoardItems(
    board,
    members,
    ([x, y]) => [
      round6(cx + (x - cx) * cos - (y - cy) * sin),
      round6(cy + (x - cx) * sin + (y - cy) * cos),
    ],
    degrees,
  );
  return { ...result, created: [] };
}
