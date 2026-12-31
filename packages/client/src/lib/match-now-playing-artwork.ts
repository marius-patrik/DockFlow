import type { RadioCandidate } from '@dockflow/plugin-music/functions/music-radio-depth';
import { fold } from './music-radio-depth-fold';

/** Match an ICY "Artist - Title" against library tracks for artwork. */
export function matchNowPlayingArtwork(
  artist: string,
  title: string,
  candidates: RadioCandidate[],
): RadioCandidate | null {
  let best: RadioCandidate | null = null;
  let bestScore = 0;
  for (const c of candidates) {
    if (!c.artworkUrl) continue;
    let s = 0;
    if (title && fold(c.title) === fold(title)) s += 2;
    else if (title && fold(c.title).includes(fold(title))) s += 1;
    if (artist && fold(c.artist) === fold(artist)) s += 2;
    else if (artist && fold(c.artist).includes(fold(artist))) s += 1;
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return bestScore >= 2 ? best : null;
}
