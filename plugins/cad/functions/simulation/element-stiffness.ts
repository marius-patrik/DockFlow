import { num } from './num';
import { strainMatrix } from './strain-matrix';

/** Hex-8 element stiffness (24×24) for a rectangular element, 2×2×2 Gauss. */
export function elementStiffness(
  size: [number, number, number],
  eMpa: number,
  nu: number,
): Float64Array {
  const lambda = (eMpa * nu) / ((1 + nu) * (1 - 2 * nu));
  const mu = eMpa / (2 * (1 + nu));
  const D = new Float64Array(36);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) D[i * 6 + j] = lambda + (i === j ? 2 * mu : 0);
  for (let i = 3; i < 6; i++) D[i * 6 + i] = mu;
  const ke = new Float64Array(24 * 24);
  const g = 1 / Math.sqrt(3);
  for (const gx of [-g, g])
    for (const gy of [-g, g])
      for (const gz of [-g, g]) {
        const B = strainMatrix([gx, gy, gz], size);
        const detJ = (size[0] * size[1] * size[2]) / 8;
        // ke += B^T D B detJ
        const Db = new Float64Array(6 * 24);
        for (let r = 0; r < 6; r++)
          for (let c = 0; c < 24; c++) {
            let s = 0;
            for (let m = 0; m < 6; m++) s += num(D, r * 6 + m) * num(B, m * 24 + c);
            Db[r * 24 + c] = s;
          }
        for (let r = 0; r < 24; r++)
          for (let c = 0; c < 24; c++) {
            let s = 0;
            for (let m = 0; m < 6; m++) s += num(B, m * 24 + r) * num(Db, m * 24 + c);
            ke[r * 24 + c] = num(ke, r * 24 + c) + s * detJ;
          }
      }
  return ke;
}
