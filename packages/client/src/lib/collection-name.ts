import { classifyLibraryView } from './classify-library-view';
import { type LibraryViewItem, SEQUEL_SUFFIX } from './video-metadata';

/** Collection/set name for a movie: explicit collection tag wins,
 * otherwise the franchise base title with sequel suffix stripped.
 * Returns null for standalones (caller groups only 2+). */
export function collectionName(item: LibraryViewItem): string | null {
  const tagged = item.tags.collection ?? item.tags.set ?? item.tags.franchise;
  if (tagged?.trim()) return tagged.trim();
  if (classifyLibraryView(item) !== 'movies') return null;
  const base = item.title.replace(SEQUEL_SUFFIX, '').trim();
  return base && base.toLowerCase() !== item.title.toLowerCase() ? base : null;
}
