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

export const NOISE =
  /\b(2160p|1080p|720p|480p|4k|uhd|hdr10?\+?|dv|dolby|atmos|bluray|blu-ray|web-?dl|webrip|hdtv|dvdrip|bdrip|x26[45]|h\.?26[45]|hevc|av1|aac|dts|truehd|remux|proper|repack|extended|unrated|directors?\.?cut)\b/gi;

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

export interface M3uEntry {
  path: string;
  title: string | null;
  durationSec: number | null;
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
