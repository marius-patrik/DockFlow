import { loadRecentEntities } from './load-recent-entities';
import { mergeRecentEntity } from './merge-recent-entity';
import { RECENT_ENTITIES_KEY, type RecentEntity } from './recent-entity';

/**
 * Record a table/site use for the MRU switcher (UX §2). Called from
 * the one request point per kind — `requestDbTable` in the store and
 * `openBrowserTab` — so every route (palette, panel, switcher itself)
 * refreshes the same record. Private browser tabs never record.
 */
export function recordRecentEntity(entry: Omit<RecentEntity, 'at'>): void {
  try {
    const next = mergeRecentEntity(loadRecentEntities(), { ...entry, at: Date.now() });
    localStorage.setItem(RECENT_ENTITIES_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable (private mode): recents are best-effort.
  }
}
