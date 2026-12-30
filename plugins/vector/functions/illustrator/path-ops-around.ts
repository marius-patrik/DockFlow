import { identityMatrix } from './identity-matrix';
import type { Vec } from './model';
import { multiplyMatrix } from './multiply-matrix';
import type { Matrix } from './path-ops';

export const around = (pivot: Vec, m: Matrix): Matrix =>
  multiplyMatrix(
    { ...identityMatrix(), e: pivot.x, f: pivot.y },
    multiplyMatrix(m, { ...identityMatrix(), e: -pivot.x, f: -pivot.y }),
  );
