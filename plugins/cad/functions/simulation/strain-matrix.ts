import { shapeDerivatives } from './shape-derivatives';

export function strainMatrix(
  xi: [number, number, number],
  size: [number, number, number],
): Float64Array {
  const dN = shapeDerivatives(xi, size);
  const B = new Float64Array(6 * 24);
  for (let n = 0; n < 8; n++) {
    const [dx = 0, dy = 0, dz = 0] = dN[n] ?? [];
    const c = n * 3;
    B[0 * 24 + c] = dx;
    B[1 * 24 + c + 1] = dy;
    B[2 * 24 + c + 2] = dz;
    B[3 * 24 + c] = dy;
    B[3 * 24 + c + 1] = dx;
    B[4 * 24 + c + 1] = dz;
    B[4 * 24 + c + 2] = dy;
    B[5 * 24 + c] = dz;
    B[5 * 24 + c + 2] = dx;
  }
  return B;
}
