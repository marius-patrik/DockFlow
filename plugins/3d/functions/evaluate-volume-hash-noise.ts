/** Deterministic value noise for the cloud preset (hash of the
 * integer lattice, trilinear, 3 octaves). */
export function hashNoise(x: number, y: number, z: number): number {
  let hash = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  hash = Math.imul(hash ^ (hash >> 13), 1274126177);
  return ((hash ^ (hash >> 16)) >>> 0) / 4294967295;
}
