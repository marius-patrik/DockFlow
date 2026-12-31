import { foldMusicText } from '@dockflow/lib/fold-music-text';
import type { MusicOmnibarSuggestion, MusicOmnibarTrack } from '@dockflow/lib/music-shell';
import { parseMusicOmnibarCommand } from '@dockflow/lib/parse-music-omnibar-command';

/** Library matches (diacritics-folded, title > artist > album) plus a
 *  transport-command suggestion when the query is a verb. */
export function buildMusicOmnibarSuggestions(
  tracks: MusicOmnibarTrack[],
  query: string,
  limit = 8,
): MusicOmnibarSuggestion[] {
  const folded = foldMusicText(query);
  const suggestions: MusicOmnibarSuggestion[] = [];
  const command = parseMusicOmnibarCommand(query);
  if (command) {
    suggestions.push({
      id: `cmd:${command}`,
      label: query.trim(),
      description: 'Music',
      trackId: null,
      command,
    });
  }
  if (!folded) return suggestions;
  const scored = tracks
    .map((track) => {
      const title = foldMusicText(track.title);
      const artist = foldMusicText(track.artist);
      const album = foldMusicText(track.album ?? '');
      const score = title.startsWith(folded)
        ? 0
        : title.includes(folded)
          ? 1
          : artist.includes(folded)
            ? 2
            : album.includes(folded)
              ? 3
              : -1;
      return { track, score };
    })
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => a.score - b.score || a.track.title.localeCompare(b.track.title));
  for (const { track } of scored.slice(0, limit)) {
    suggestions.push({
      id: `track:${track.id}`,
      label: track.title,
      description: [track.artist, track.album].filter(Boolean).join(' · '),
      trackId: track.id,
      command: null,
    });
  }
  return suggestions;
}
