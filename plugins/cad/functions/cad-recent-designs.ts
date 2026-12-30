import type { CadLibraryEntry } from './documents';
import { searchCadLibrary } from './search-cad-library';

/** Recent designs: opened (or updated) newest first, minus cleared ones. */
export function cadRecentDesigns(entries: CadLibraryEntry[], limit = 10): CadLibraryEntry[] {
  return searchCadLibrary(entries)
    .filter((entry) => !entry.meta.hiddenFromRecent)
    .slice(0, Math.max(0, limit));
}
