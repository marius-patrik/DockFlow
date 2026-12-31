import { applyOp } from './apply-op';
import type { EditOp } from './collaboration';

export function applyOps(text: string, ops: EditOp[]): string {
  return ops.reduce(applyOp, text);
}
