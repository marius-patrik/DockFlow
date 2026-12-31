/** Deterministic hash → [0,1). */
export function hash01(seed: number, index: number, salt = 0): number {
  let h = (seed * 374761393 + index * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}
