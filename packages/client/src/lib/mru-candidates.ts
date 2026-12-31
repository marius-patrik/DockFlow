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
