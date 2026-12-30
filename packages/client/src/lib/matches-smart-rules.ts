import type { LibraryItemLike, SmartRules } from './video-library';

export function matchesSmartRules(item: LibraryItemLike, rules: SmartRules): boolean {
  if (rules.kind && item.kind !== rules.kind) return false;
  if (rules.unwatched && item.watched) return false;
  if (rules.favourite && !item.favourite) return false;
  if (rules.minRating !== undefined && item.rating < rules.minRating) return false;
  if (rules.folderContains && !item.path.toLowerCase().includes(rules.folderContains.toLowerCase()))
    return false;
  if (
    rules.maxDurationSec !== undefined &&
    (item.durationSec === null || item.durationSec > rules.maxDurationSec)
  )
    return false;
  if (rules.search && !item.title.toLowerCase().includes(rules.search.toLowerCase())) return false;
  return true;
}
