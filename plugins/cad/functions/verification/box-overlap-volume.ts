/** Analytic overlap volume of two axis-aligned boxes (interference). */
export function boxOverlapVolume(
  a: { min: [number, number, number]; max: [number, number, number] },
  b: { min: [number, number, number]; max: [number, number, number] },
): number {
  let volume = 1;
  for (let axis = 0; axis < 3; axis++) {
    const overlap =
      Math.min(a.max[axis] ?? 0, b.max[axis] ?? 0) - Math.max(a.min[axis] ?? 0, b.min[axis] ?? 0);
    if (overlap <= 0) return 0;
    volume *= overlap;
  }
  return volume;
}
