import type { CadMatrix } from './assembly';
import { rad } from './assembly-rad';

export function rotationY(degrees: number): CadMatrix {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
}
