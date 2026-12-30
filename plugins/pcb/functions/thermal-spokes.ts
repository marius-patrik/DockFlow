import type { Ring } from '@dockflow/plugin-vector/functions/illustrator/pathfinder';
import type { Point } from './zones';

/** Thermal-relief spoke rectangles bridging a pad to the zone fill. */
export function thermalSpokes(
  centre: Point,
  padRadius: number,
  gap: number,
  bridgeWidth: number,
  count: number,
  angleDeg: number,
): Ring[] {
  const spokes: Ring[] = [];
  for (let i = 0; i < count; i++) {
    const angle = ((angleDeg + (360 / Math.max(1, count)) * i) * Math.PI) / 180;
    const dir: Point = [Math.cos(angle), Math.sin(angle)];
    const perp: Point = [-dir[1], dir[0]];
    const inner = Math.max(0, padRadius - bridgeWidth / 2);
    const outer = padRadius + gap + bridgeWidth;
    const at = (along: number, across: number): Point => [
      centre[0] + dir[0] * along + perp[0] * across,
      centre[1] + dir[1] * along + perp[1] * across,
    ];
    spokes.push([
      at(inner, -bridgeWidth / 2),
      at(outer, -bridgeWidth / 2),
      at(outer, bridgeWidth / 2),
      at(inner, bridgeWidth / 2),
    ]);
  }
  return spokes;
}
