/** Custom toolbar editing: add/remove/reorder tool ids. */
export function editCustomToolbar(
  toolbar: string[],
  op: { add?: string; remove?: string | undefined; move?: { id: string; to: number } },
): string[] {
  let next = [...toolbar];
  if (op.add && !next.includes(op.add)) next.push(op.add);
  if (op.remove) next = next.filter((id) => id !== op.remove);
  if (op.move) {
    next = next.filter((id) => id !== op.move?.id);
    next.splice(Math.max(0, Math.min(next.length, op.move.to)), 0, op.move.id);
  }
  return next;
}
