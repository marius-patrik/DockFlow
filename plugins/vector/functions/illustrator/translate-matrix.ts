import { identityMatrix } from './identity-matrix';
import type { Matrix } from './path-ops';

export const translateMatrix = (dx: number, dy: number): Matrix => ({
  ...identityMatrix(),
  e: dx,
  f: dy,
});
