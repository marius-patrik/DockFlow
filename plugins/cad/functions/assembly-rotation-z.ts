import type { CadMatrix } from './assembly';
import { rad } from './assembly-rad';

export function rotationZ(degrees: number): CadMatrix {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
