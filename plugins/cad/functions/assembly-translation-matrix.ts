import type { CadMatrix } from './assembly';

export function translationMatrix(t: [number, number, number]): CadMatrix {
  return [1, 0, 0, t[0], 0, 1, 0, t[1], 0, 0, 1, t[2], 0, 0, 0, 1];
}
