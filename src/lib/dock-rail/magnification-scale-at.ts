/** Dock magnification for one icon: linear falloff from the pointer,
 * reaching 1 at `falloff` icon-widths away. */
export function magnificationScaleAt(
  distance: number,
  size: number,
  falloff: number,
  maxScale: number,
): number {
  const radius = Math.max(1, size) * Math.min(6, Math.max(0.5, falloff));
  const lift = Math.max(0, 1 - Math.abs(distance) / radius);
  return 1 + lift * (Math.max(1, maxScale) - 1);
}
