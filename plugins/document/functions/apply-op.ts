import type { EditOp } from './collaboration';

export function applyOp(text: string, op: EditOp): string {
  const pos = Math.max(0, Math.min(text.length, op.pos));
  if (op.kind === 'insert') return text.slice(0, pos) + op.text + text.slice(pos);
  return text.slice(0, pos) + text.slice(pos + Math.max(0, op.length));
}
