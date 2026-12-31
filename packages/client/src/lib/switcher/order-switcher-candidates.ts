import { mruCandidates } from '@/lib/mru-candidates';

/**
 * Switcher order with favourites (UX §2 recently used + favourites in
 * one switcher): open favourites first in most-recently-used order,
 * then the remaining open panels in MRU order. The active panel and
 * closed favourites drop out, matching `mruCandidates`.
 */
export function orderSwitcherCandidates(
  openIds: readonly string[],
  mru: readonly string[],
  activeId: string | null,
  favourites: readonly string[],
): string[] {
  const ranked = mruCandidates(openIds, mru, activeId);
  const favouriteSet = new Set(favourites);
  const pinned = ranked.filter((id) => favouriteSet.has(id));
  const rest = ranked.filter((id) => !favouriteSet.has(id));
  return [...pinned, ...rest];
}
