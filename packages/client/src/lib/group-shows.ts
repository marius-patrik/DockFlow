import { classifyLibraryView } from './classify-library-view';
import type { LibraryViewItem, ShowGroup } from './video-metadata';

/** Group show episodes by series title then season, episodes sorted,
 * gaps in episode numbering reported. */
export function groupShows(items: LibraryViewItem[]): ShowGroup[] {
  const byTitle = new Map<string, LibraryViewItem[]>();
  for (const item of items) {
    if (classifyLibraryView(item) !== 'shows') continue;
    const list = byTitle.get(item.title) ?? [];
    list.push(item);
    byTitle.set(item.title, list);
  }
  return [...byTitle.entries()]
    .map(([title, episodes]) => {
      const bySeason = new Map<number, LibraryViewItem[]>();
      for (const ep of episodes) {
        const season = ep.season ?? 0;
        const list = bySeason.get(season) ?? [];
        list.push(ep);
        bySeason.set(season, list);
      }
      const seasons = [...bySeason.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([season, eps]) => {
          const sorted = [...eps].sort((a, b) => (a.episode ?? 0) - (b.episode ?? 0));
          const present = new Set(sorted.map((e) => e.episode ?? 0));
          const max = Math.max(0, ...present);
          const missingEpisodes: number[] = [];
          for (let n = 1; n <= max; n += 1) if (!present.has(n)) missingEpisodes.push(n);
          return { season, episodes: sorted, missingEpisodes };
        });
      return {
        title,
        seasons,
        episodeCount: episodes.length,
        watchedCount: episodes.filter((e) => e.watched).length,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}
