import { foldDiscoveryText } from './fold-discovery-text';

/** Recent-search list maintenance (client-persisted, deduped, capped). */
export function pushRecentSearch(history: string[], query: string, cap = 12): string[] {
  const trimmed = query.trim();
  if (!trimmed) return history.slice(0, cap);
  const key = foldDiscoveryText(trimmed);
  return [trimmed, ...history.filter((entry) => foldDiscoveryText(entry) !== key)].slice(0, cap);
}
