import type { SchematicGraphic } from './schematic';

export function shiftGraphic(graphic: SchematicGraphic, dx: number, dy: number): SchematicGraphic {
  const copy = structuredClone(graphic) as unknown as Record<string, unknown>;
  if (typeof copy.x === 'number') copy.x += dx;
  if (typeof copy.y === 'number') copy.y += dy;
  if (Array.isArray(copy.points))
    copy.points = (copy.points as Array<[number, number]>).map(([x, y]) => [x + dx, y + dy]);
  for (const key of ['start', 'mid', 'end']) {
    const point = copy[key] as [number, number] | undefined;
    if (Array.isArray(point)) copy[key] = [point[0] + dx, point[1] + dy];
  }
  return copy as unknown as SchematicGraphic;
}
