import { foldText } from './fold-text';
import type { LyricsResult } from './music-catalogue';
import { fetchJson } from './music-catalogue-fetch-json';

export async function fetchLyrics(artist: string, title: string): Promise<LyricsResult | null> {
  const data = await fetchJson<
    {
      trackName: string;
      artistName: string;
      plainLyrics?: string;
      syncedLyrics?: string;
    }[]
  >('lrclib', `https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`)}`);
  if (!data?.length) return null;
  const best =
    data.find(
      (entry) =>
        foldText(entry.artistName).includes(foldText(artist).split(' ')[0] ?? '') &&
        foldText(entry.trackName) === foldText(title),
    ) ?? data[0];
  if (!best) return null;
  return {
    plain: best.plainLyrics ?? null,
    synced: best.syncedLyrics ?? null,
    source: 'lrclib',
    trackName: best.trackName,
    artistName: best.artistName,
  };
}
