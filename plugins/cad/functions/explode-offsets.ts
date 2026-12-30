/**
 * Explode offsets per assembly instance: direction from the assembly
 * centroid through the instance centre, scaled by factor × spread.
 * This is the same offset model drawing exploded views consume, so a
 * storyboard drives §14 exploded views.
 */
export function explodeOffsets(
  instances: Array<{ instanceId: string; centre: [number, number, number] }>,
  factor: number,
  spreadMm = 40,
): Record<string, [number, number, number]> {
  if (instances.length === 0) return {};
  const centroid: [number, number, number] = [0, 0, 0];
  for (const instance of instances)
    for (let axis = 0; axis < 3; axis++)
      centroid[axis] = (centroid[axis] ?? 0) + (instance.centre[axis] ?? 0) / instances.length;
  const offsets: Record<string, [number, number, number]> = {};
  for (const instance of instances) {
    const delta: [number, number, number] = [
      instance.centre[0] - centroid[0],
      instance.centre[1] - centroid[1],
      instance.centre[2] - centroid[2],
    ];
    const length = Math.hypot(delta[0], delta[1], delta[2]);
    const direction: [number, number, number] =
      length > 1e-6 ? [delta[0] / length, delta[1] / length, delta[2] / length] : [0, 0, 1];
    const distance = factor * (spreadMm + length * 0.6);
    offsets[instance.instanceId] = [
      direction[0] * distance,
      direction[1] * distance,
      direction[2] * distance,
    ];
  }
  return offsets;
}
