import { num } from './num';
import { principalStresses } from './principal-stresses';
import type { Grid } from './simulation-types';
import { strainMatrix } from './strain-matrix';

export function elementStress(
  grid: Grid,
  displacement: Float64Array,
  eMpa: number,
  nu: number,
  thermalStrain = 0,
): Array<{
  stress: number[];
  strain: number[];
  vonMises: number;
  principal: [number, number, number];
}> {
  const lambda = (eMpa * nu) / ((1 + nu) * (1 - 2 * nu));
  const mu = eMpa / (2 * (1 + nu));
  const g = 1 / Math.sqrt(3);
  const gaussPoints: Array<[number, number, number]> = [];
  for (const gx of [-g, g])
    for (const gy of [-g, g]) for (const gz of [-g, g]) gaussPoints.push([gx, gy, gz]);
  const matrices = gaussPoints.map((point) => strainMatrix(point, grid.size));
  return grid.elements.map((nodes) => {
    const local = new Float64Array(24);
    for (let n = 0; n < 8; n++)
      for (let a = 0; a < 3; a++) local[n * 3 + a] = num(displacement, num(nodes, n) * 3 + a);
    // Worst Gauss point wins: centre sampling misses bending peaks.
    let worst: {
      stress: [number, number, number, number, number, number];
      strain: number[];
      vonMises: number;
    } | null = null;
    for (const B of matrices) {
      const strain: number[] = new Array(6).fill(0);
      for (let r = 0; r < 6; r++)
        for (let c = 0; c < 24; c++)
          strain[r] = num(strain, r) + num(B, r * 24 + c) * num(local, c);
      const mech = strain.map((v, i) => v - (i < 3 ? thermalStrain : 0));
      const trace = num(mech, 0) + num(mech, 1) + num(mech, 2);
      const stress: [number, number, number, number, number, number] = [
        lambda * trace + 2 * mu * num(mech, 0),
        lambda * trace + 2 * mu * num(mech, 1),
        lambda * trace + 2 * mu * num(mech, 2),
        mu * num(mech, 3),
        mu * num(mech, 4),
        mu * num(mech, 5),
      ];
      const [sx = 0, sy = 0, sz = 0, txy = 0, tyz = 0, txz = 0] = stress;
      const vonMises = Math.sqrt(
        0.5 * ((sx - sy) ** 2 + (sy - sz) ** 2 + (sz - sx) ** 2) +
          3 * (txy ** 2 + tyz ** 2 + txz ** 2),
      );
      if (!worst || vonMises > worst.vonMises) worst = { stress, strain, vonMises };
    }
    const result = worst as {
      stress: [number, number, number, number, number, number];
      strain: number[];
      vonMises: number;
    };
    return { ...result, principal: principalStresses(result.stress) };
  });
}
