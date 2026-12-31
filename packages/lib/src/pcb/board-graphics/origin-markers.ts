import type { Board } from '@dockflow/lib/pcb/board';
import type { Point } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';

/** Origin marker geometry (cross + circle) for board/drill origins. */
export function originMarkers(board: Board) {
  const origins = board.origins ?? { board: [0, 0] as Point, drill: [0, 0] as Point };
  const marker = (centre: Point) => ({
    centre,
    lines: [
      [
        [centre[0] - 3, centre[1]],
        [centre[0] + 3, centre[1]],
      ],
      [
        [centre[0], centre[1] - 3],
        [centre[0], centre[1] + 3],
      ],
    ] as Array<[Point, Point]>,
    radius: 2,
  });
  return { board: marker(origins.board), drill: marker(origins.drill) };
}
