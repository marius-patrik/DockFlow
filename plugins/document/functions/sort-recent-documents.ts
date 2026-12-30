import type { RecentDocument } from './backstage';

/** Pinned first (Word Recent pane), then most recently opened. */
export function sortRecentDocuments(list: RecentDocument[]): RecentDocument[] {
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt);
}
