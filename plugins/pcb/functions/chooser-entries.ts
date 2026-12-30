import type { ChooserEntry, SymbolChooserState } from './schematic-symbols';
import { type SymbolDef, symbolBodyStyles, symbolPinsFor, symbolUnitCount } from './symbol-library';

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Ranked chooser search: exact/prefix/name/keyword, favourites first on ties. */
export function chooserEntries(
  library: SymbolDef[],
  query: string,
  state: SymbolChooserState = { recents: [], favourites: [] },
): ChooserEntry[] {
  const q = fold(query.trim());
  const entries: ChooserEntry[] = [];
  for (const def of library) {
    let score = 0;
    if (q) {
      const libId = fold(def.libId);
      const name = fold(def.name);
      const haystack = fold(`${def.libId} ${def.description} ${def.keywords}`);
      if (libId === q || name === q) score = 100;
      else if (name.startsWith(q) || libId.startsWith(q)) score = 80;
      else if (name.includes(q)) score = 60;
      else if (q.split(/\s+/).every((word) => haystack.includes(word))) score = 40;
      else continue;
    }
    entries.push({
      def,
      score,
      recent: state.recents.includes(def.libId),
      favourite: state.favourites.includes(def.libId),
      unitCount: symbolUnitCount(def),
      bodyStyles: symbolBodyStyles(def),
      pinCount: symbolPinsFor(def, 1, 1).length,
    });
  }
  const recentRank = (entry: ChooserEntry) => {
    const index = state.recents.indexOf(entry.def.libId);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  return entries.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.favourite) - Number(a.favourite) ||
      recentRank(a) - recentRank(b) ||
      a.def.libId.localeCompare(b.def.libId),
  );
}
