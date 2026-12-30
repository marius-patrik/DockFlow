/** Trail segments from each instance's assembled centre to its
 * current (exploded/transformed) centre. */
export function trailSegments(
  instances: Array<{ instanceId: string; centre: [number, number, number] }>,
  offsets: Record<string, [number, number, number]>,
): Array<[[number, number, number], [number, number, number]]> {
  return instances
    .filter((instance) => {
      const offset = offsets[instance.instanceId];
      return offset && Math.hypot(offset[0], offset[1], offset[2]) > 0.01;
    })
    .map((instance) => {
      const offset = offsets[instance.instanceId] ?? [0, 0, 0];
      return [
        instance.centre,
        [
          instance.centre[0] + offset[0],
          instance.centre[1] + offset[1],
          instance.centre[2] + offset[2],
        ],
      ] as [[number, number, number], [number, number, number]];
    });
}
