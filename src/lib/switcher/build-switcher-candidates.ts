import { orderSwitcherCandidates } from './order-switcher-candidates';
import type { SwitcherCandidate } from './switcher-candidate';

/** Closed recents shown after the open panels, favourites aside. */
export const SWITCHER_RECENT_LIMIT = 8;

/**
 * Switcher rows (UX §2): favourites first — open favourites in MRU
 * order, then favourited closed recents in recency order — then the
 * remaining open panels in MRU order, then closed recent files and
 * conversations (most recent first, capped). A recent file that is
 * already open, and the currently selected conversation, drop out:
 * the open-panel row already reaches them.
 */
export function buildSwitcherCandidates(input: {
  openIds: readonly string[];
  mru: readonly string[];
  activeId: string | null;
  favourites: readonly string[];
  recentFiles: readonly string[];
  openFiles: readonly string[];
  conversations: readonly { id: number; title: string }[];
  selectedConversationId: number | null;
  recentLimit?: number;
}): SwitcherCandidate[] {
  const favouriteSet = new Set(input.favourites);
  const openRanked = orderSwitcherCandidates(
    input.openIds,
    input.mru,
    input.activeId,
    input.favourites,
  );
  const openRows: SwitcherCandidate[] = openRanked.map((id) => ({
    id,
    kind: 'panel',
    target: id,
    label: id,
    detail: '',
  }));
  const openFileSet = new Set(input.openFiles);
  const seenFiles = new Set<string>();
  const fileRows: SwitcherCandidate[] = [];
  for (const path of input.recentFiles) {
    if (openFileSet.has(path) || seenFiles.has(path)) continue;
    seenFiles.add(path);
    fileRows.push({
      id: `file:${path}`,
      kind: 'file',
      target: path,
      label: path.split('/').pop() ?? path,
      detail: path,
    });
  }
  const chatRows: SwitcherCandidate[] = input.conversations
    .filter((conversation) => conversation.id !== input.selectedConversationId)
    .map((conversation) => ({
      id: `chat:${conversation.id}`,
      kind: 'chat' as const,
      target: String(conversation.id),
      label: conversation.title.trim(),
      detail: '',
    }));
  const closed = [...fileRows, ...chatRows];
  const closedFavourites = closed.filter((row) => favouriteSet.has(row.id));
  const closedRest = closed
    .filter((row) => !favouriteSet.has(row.id))
    .slice(0, input.recentLimit ?? SWITCHER_RECENT_LIMIT);
  const openFavourites = openRows.filter((row) => favouriteSet.has(row.id));
  const openRest = openRows.filter((row) => !favouriteSet.has(row.id));
  return [...openFavourites, ...closedFavourites, ...openRest, ...closedRest];
}
