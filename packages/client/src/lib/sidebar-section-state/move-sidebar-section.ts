/**
 * Move one stacked sidebar section within its order (UX §20 Shell).
 * `target` is the section it lands on: dropping onto a section takes
 * that section's place, shifting the rest. A numeric target moves by
 * that many places (keyboard reorder). Unknown ids and moves that
 * change nothing return the order unchanged, so callers can skip the
 * settings write.
 */
export function moveSidebarSection(
  order: readonly string[],
  id: string,
  target: string | number,
): string[] {
  const from = order.indexOf(id);
  if (from === -1) return [...order];
  const to =
    typeof target === 'number'
      ? Math.min(order.length - 1, Math.max(0, from + target))
      : order.indexOf(target);
  if (to === -1 || to === from) return [...order];
  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
