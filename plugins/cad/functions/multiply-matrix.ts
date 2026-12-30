import type { CadMatrix } from './assembly';

export function multiplyMatrix(a: CadMatrix, b: CadMatrix): CadMatrix {
  const out = new Array<number>(16).fill(0) as CadMatrix;
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++)
      for (let k = 0; k < 4; k++)
        out[row * 4 + col] =
          (out[row * 4 + col] ?? 0) + (a[row * 4 + k] ?? 0) * (b[k * 4 + col] ?? 0);
  return out;
}
