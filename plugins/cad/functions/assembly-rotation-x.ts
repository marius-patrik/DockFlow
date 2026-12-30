import type { CadMatrix } from './assembly';
import { rad } from './assembly-rad';

export function rotationX(degrees: number): CadMatrix {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
}
