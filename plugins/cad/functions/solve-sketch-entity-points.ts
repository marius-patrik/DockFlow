import type { SketchView, Vec } from './solve-sketch';
import { arcCenter } from './solve-sketch-arc-center';
import { norm } from './solve-sketch-norm';
import { num } from './solve-sketch-num';
import { sub } from './solve-sketch-sub';

export function entityPoints(
  view: SketchView,
  index: number,
): { start: Vec; end: Vec; mid: Vec; center: Vec; radius: number } {
  const entity = view.entities[index];
  const o = num(view.layout.offsets, index);
  const p = view.params;
  if (entity?.type === 'line') {
    const start: Vec = [num(p, o), num(p, o + 1)];
    const end: Vec = [num(p, o + 2), num(p, o + 3)];
    return {
      start,
      end,
      mid: [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2],
      center: [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2],
      radius: norm(sub(end, start)) / 2,
    };
  }
  if (entity?.type === 'arc') {
    const start: Vec = [num(p, o), num(p, o + 1)];
    const mid: Vec = [num(p, o + 2), num(p, o + 3)];
    const end: Vec = [num(p, o + 4), num(p, o + 5)];
    const center = arcCenter(start, mid, end);
    return { start, end, mid, center, radius: norm(sub(start, center)) };
  }
  const center: Vec = [num(p, o), num(p, o + 1)];
  return { start: center, end: center, mid: center, center, radius: Math.abs(num(p, o + 2)) };
}
