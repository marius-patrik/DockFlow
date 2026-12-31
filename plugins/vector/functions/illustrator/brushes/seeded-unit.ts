/** Deterministic 0..1 hash; brush variation never uses Math.random. */
export function seededUnit(seed: number): number {
  let h = Math.floor(seed * 1000) | 0;
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
