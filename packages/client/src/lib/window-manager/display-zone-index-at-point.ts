import type { WindowRect } from './window-types';

/** Index of the zone containing a point; nearest zone when outside all. */
export function displayZoneIndexAtPoint(zones: WindowRect[], x: number, y: number): number {
  const inside = zones.findIndex(
    (zone) => x >= zone.x && x < zone.x + zone.width && y >= zone.y && y < zone.y + zone.height,
  );
  if (inside >= 0) return inside;
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  zones.forEach((zone, index) => {
    const dx = Math.max(zone.x - x, 0, x - (zone.x + zone.width));
    const dy = Math.max(zone.y - y, 0, y - (zone.y + zone.height));
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}
