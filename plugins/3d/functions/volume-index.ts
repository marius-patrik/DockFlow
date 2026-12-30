/** Row-major voxel index: (z * resY + y) * resX + x. */
export const volumeIndex = (
  resolution: [number, number, number],
  x: number,
  y: number,
  z: number,
) => (z * resolution[1] + y) * resolution[0] + x;
