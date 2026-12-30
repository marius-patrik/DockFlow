import type { EditOp } from './collaboration';
import { transformOp } from './transform-op';

export function transformAgainst(op: EditOp, others: EditOp[]): EditOp {
  return others.reduce(transformOp, op);
}
