import { playableUrl } from './video-extensions-playable-url';

/** Poster/subtitle candidate URLs found in a provider response body. */
export function extractMetadataCandidates(
  text: string,
  baseUrl: string,
): {
  posters: string[];
  subtitles: string[];
} {
  const found = text.match(/https?:\/\/[^\s"'<>\\)]+/g) ?? [];
  const posters = new Set<string>();
  const subtitles = new Set<string>();
  for (const raw of found) {
    const url = playableUrl(raw.replace(/[.,;]+$/, ''), baseUrl);
    if (!url) continue;
    const path = new URL(url).pathname.toLowerCase();
    if (/\.(jpg|jpeg|png|webp)$/.test(path)) posters.add(url);
    else if (/\.(srt|vtt|ass|ssa)$/.test(path)) subtitles.add(url);
  }
  return { posters: [...posters].slice(0, 20), subtitles: [...subtitles].slice(0, 20) };
}
