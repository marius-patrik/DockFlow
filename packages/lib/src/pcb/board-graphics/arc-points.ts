import type { BoardGraphic } from '@dockflow/lib/pcb/board';
import { arcCircle } from '@dockflow/lib/pcb/board-graphics/arc-circle';
import type { Point } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';

/** Sampled arc polyline from start through mid to end. */
export function arcPoints(graphic: BoardGraphic, steps = 32): Point[] {
  const mid = graphic.mid ?? graphic.end;
  const circle = arcCircle(graphic.start, mid, graphic.end);
  if (!circle) return [graphic.start, mid, graphic.end];
  const angleOf = (p: Point) => Math.atan2(p[1] - circle.centre[1], p[0] - circle.centre[0]);
  // Choose the sweep direction (cw/ccw) that passes through mid.
  const norm = (a: number) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const ccw = norm(angleOf(graphic.end) - angleOf(graphic.start));
  const midCcw = norm(angleOf(mid) - angleOf(graphic.start));
  const sweep = midCcw <= ccw ? ccw : ccw - Math.PI * 2;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = angleOf(graphic.start) + (sweep * i) / steps;
    return [
      circle.centre[0] + circle.radius * Math.cos(angle),
      circle.centre[1] + circle.radius * Math.sin(angle),
    ] as Point;
  });
}
