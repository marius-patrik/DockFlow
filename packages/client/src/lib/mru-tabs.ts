/**
 * Most-recently-used tab order for the Ctrl+Tab editor switcher —
 * general customisation, any profile. Pure bookkeeping: the store
 * mirrors panel activation into `panelMru`, and the switcher lists
 * open panels in that order (VS Code's working-files MRU quick open).
 */

export const MRU_CAP = 50;

/** Record a panel activation: most recent first, deduped, capped.
 * Null (no active panel) leaves the order untouched. */
export function pushMru(
  order: readonly string[],
  id: string | null,
  cap: number = MRU_CAP,
): string[] {
  if (!id) return [...order];
  return [id, ...order.filter((entry) => entry !== id)].slice(0, cap);
}

/**
 * Switcher candidates: open panels other than the active one, most
 * recently used first; panels never activated this session follow in
 * their open (tab) order. Closed panels drop out.
 */
export function mruCandidates(
  openIds: readonly string[],
  mru: readonly string[],
  activeId: string | null,
): string[] {
  const open = new Set(openIds);
  const ranked = mru.filter((id) => open.has(id) && id !== activeId);
  const rest = openIds.filter((id) => id !== activeId && !ranked.includes(id));
  return [...ranked, ...rest];
}

/** Move the switcher highlight by `delta`, wrapping at both ends. */
export function cycleMruIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((current + delta) % length) + length) % length;
}
