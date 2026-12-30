/**
 * One reorder step in the plugins UI: move `id` one place within
 * the viewed scope's effective load order and return the full
 * order to persist with `plugins.setOrder`. Placements for
 * currently-absent folders ride along after the available ids in
 * their existing relative order, so reordering what is present
 * never forgets where a returning folder loads. Returns null when
 * the move would leave the list (first up / last down / unknown
 * id) so the caller can leave state untouched.
 */
export function reorderPluginOrder(
  effectiveOrder: readonly string[],
  scopeOrder: readonly string[],
  id: string,
  direction: -1 | 1,
): string[] | null {
  const from = effectiveOrder.indexOf(id);
  const to = from + direction;
  if (from === -1 || to < 0 || to >= effectiveOrder.length) return null;
  const next = [...effectiveOrder];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved as string);
  const available = new Set(effectiveOrder);
  for (const placed of scopeOrder) {
    if (!available.has(placed) && !next.includes(placed)) next.push(placed);
  }
  return next;
}
