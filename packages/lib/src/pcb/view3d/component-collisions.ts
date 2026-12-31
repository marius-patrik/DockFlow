import type { Board } from '@dockflow/lib/pcb/board';
import { buildBoardScene } from '@dockflow/lib/pcb/view3d/build-board-scene';
import { rotate } from '@dockflow/lib/pcb/view3d/rotate';
import type { Collision, SceneBox, View3dOptions } from '@dockflow/lib/pcb/view3d/view3d-types';

/** Component-vs-component AABB collision + clearance report (same side). */
export function componentCollisions(
  board: Board,
  options: View3dOptions & { minClearance?: number } = {},
): Collision[] {
  const scene = buildBoardScene(board, { ...options, showCopper: false, showSilk: false });
  const parts = scene.boxes.filter(
    (b) => b.kind === 'component' || b.kind === 'placeholder' || b.kind === 'model',
  );
  const aabb = (box: SceneBox) => {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sy]) => rotate((sx! * box.size[0]) / 2, (sy! * box.size[1]) / 2, box.angle));
    const xs = corners.map((c) => box.center[0] + c[0]);
    const ys = corners.map((c) => box.center[1] + c[1]);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
      minZ: box.center[2] - box.size[2] / 2,
      maxZ: box.center[2] + box.size[2] / 2,
    };
  };
  const result: Collision[] = [];
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]!;
      const b = parts[j]!;
      if (a.side !== b.side) continue;
      const ba = aabb(a);
      const bb = aabb(b);
      const overlapX = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX);
      const overlapY = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
      const overlapZ = Math.min(ba.maxZ, bb.maxZ) - Math.max(ba.minZ, bb.minZ);
      const gapX = Math.max(ba.minX - bb.maxX, bb.minX - ba.maxX);
      const gapY = Math.max(ba.minY - bb.maxY, bb.minY - ba.maxY);
      const clearance = Math.hypot(Math.max(0, gapX), Math.max(0, gapY));
      if (overlapX > 0 && overlapY > 0 && overlapZ > 0)
        result.push({
          a: a.reference ?? a.id,
          b: b.reference ?? b.id,
          overlap: Math.min(overlapX, overlapY),
          clearance: 0,
        });
      else if (clearance < (options.minClearance ?? 0))
        result.push({ a: a.reference ?? a.id, b: b.reference ?? b.id, overlap: 0, clearance });
    }
  return result;
}
