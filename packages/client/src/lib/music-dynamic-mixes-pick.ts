import type { Scored } from '@dockflow/plugin-music/functions/music-dynamic-mixes';
import { foldLibraryText } from './fold-library-text';

/** Pick top scored with artist spacing (no artist twice in a row). */
export function pick(scored: Scored[], limit: number): Scored[] {
  const sorted = [...scored].sort(
    (a, b) => b.score - a.score || a.track.title.localeCompare(b.track.title),
  );
  const picked: Scored[] = [];
  const deferred: Scored[] = [];
  const perArtist = new Map<string, number>();
  for (const row of sorted) {
    if (picked.length >= limit) break;
    const artist = foldLibraryText(row.track.artist);
    const count = perArtist.get(artist) ?? 0;
    const last = picked[picked.length - 1];
    if (count >= 3 || (last && foldLibraryText(last.track.artist) === artist)) {
      deferred.push(row);
      continue;
    }
    perArtist.set(artist, count + 1);
    picked.push(row);
  }
  for (const row of deferred) {
    if (picked.length >= limit) break;
    picked.push(row);
  }
  return picked;
}
