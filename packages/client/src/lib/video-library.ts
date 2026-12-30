/** Pure video library helpers (slice 3): filename parsing, smart
 * playlist rules, M3U import/export. Server + client share these. */
import { stripStreamUrlCredentials } from './video-privacy';

export interface ParsedVideoName {
  title: string;
  year: number | null;
  season: number | null;
  episode: number | null;
  kind: 'movie' | 'show' | 'other';
}

const NOISE =
  /\b(2160p|1080p|720p|480p|4k|uhd|hdr10?\+?|dv|dolby|atmos|bluray|blu-ray|web-?dl|webrip|hdtv|dvdrip|bdrip|x26[45]|h\.?26[45]|hevc|av1|aac|dts|truehd|remux|proper|repack|extended|unrated|directors?\.?cut)\b/gi;

export function parseVideoFilename(name: string): ParsedVideoName {
  const base = name.replace(/\.[a-z0-9]{2,4}$/i, '');
  const ep = base.match(/[Ss](\d{1,2})[Ee](\d{1,3})/) ?? base.match(/\b(\d{1,2})x(\d{1,3})\b/);
  const yearMatch = base.match(/\b(19\d{2}|20\d{2})\b/);
  let title = base;
  if (ep?.index !== undefined) title = base.slice(0, ep.index);
  else if (yearMatch?.index !== undefined && yearMatch.index > 0)
    title = base.slice(0, yearMatch.index);
  title = title
    .replace(NOISE, ' ')
    .replace(/[._]+/g, ' ')
    .replace(/[[\](){}-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    title: title || base,
    year: yearMatch ? Number(yearMatch[1]) : null,
    season: ep ? Number(ep[1]) : null,
    episode: ep ? Number(ep[2]) : null,
    kind: ep ? 'show' : yearMatch ? 'movie' : 'other',
  };
}

export interface SmartRules {
  kind?: 'movie' | 'show' | 'other';
  unwatched?: boolean;
  favourite?: boolean;
  minRating?: number;
  folderContains?: string;
  maxDurationSec?: number;
  search?: string;
}

export interface LibraryItemLike {
  title: string;
  path: string;
  kind: string;
  watched: boolean;
  favourite: boolean;
  rating: number;
  durationSec: number | null;
}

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

export interface M3uEntry {
  path: string;
  title: string | null;
  durationSec: number | null;
}

export function parseM3u(text: string): M3uEntry[] {
  const entries: M3uEntry[] = [];
  let pending: { title: string | null; durationSec: number | null } = {
    title: null,
    durationSec: null,
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const rest = line.slice(8);
      const comma = rest.indexOf(',');
      const dur = Number(comma >= 0 ? rest.slice(0, comma) : rest);
      pending = {
        durationSec: Number.isFinite(dur) && dur >= 0 ? dur : null,
        title: comma >= 0 ? rest.slice(comma + 1).trim() || null : null,
      };
    } else if (!line.startsWith('#')) {
      // Imported entries persist as library paths: a signed/token URL
      // in someone else's playlist never lands raw in the database.
      entries.push({ path: stripStreamUrlCredentials(line), ...pending });
      pending = { title: null, durationSec: null };
    }
  }
  return entries;
}

export function serializeM3u(
  items: Array<{ path: string; title: string; durationSec: number | null }>,
): string {
  const lines = ['#EXTM3U'];
  for (const item of items) {
    // Exported playlists are portable files: strip stream credentials
    // from the location, and a title/path can never inject extra
    // playlist lines through embedded newlines.
    const title = item.title.replace(/[\r\n]+/g, ' ');
    lines.push(`#EXTINF:${item.durationSec === null ? -1 : Math.round(item.durationSec)},${title}`);
    lines.push(stripStreamUrlCredentials(item.path).replace(/[\r\n]+/g, ''));
  }
  return `${lines.join('\n')}\n`;
}

export const VIDEO_EXTENSIONS = new Set([
  '.mkv',
  '.mp4',
  '.m4v',
  '.mov',
  '.webm',
  '.avi',
  '.ts',
  '.m2ts',
  '.wmv',
  '.flv',
  '.mpg',
  '.mpeg',
  '.ogv',
  '.3gp',
  '.vob',
  '.iso',
]);
