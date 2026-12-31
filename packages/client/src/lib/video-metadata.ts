/** Pure video library-views + metadata engine (slice 14, parity
 * §12 remainder + §13): library view classification (movies / shows /
 * music videos / other), season-episode grouping, collections/sets,
 * duplicate detection, browse filter/sort, poster-art candidate
 * ranking, media-information formatting (container, streams, codec /
 * audio detail, tags, chapters), playback statistics (decoded/dropped
 * frames, bitrate graph, buffer health), checksum verification and
 * library database export/import validation. Server + client share
 * these; no I/O here. */
import { IMAGE_EXTENSIONS as REGISTRY_IMAGE_EXTENSIONS } from '@dockflow/lib/file-types';
export type LibraryView = 'movies' | 'shows' | 'music-videos' | 'other';
export interface LibraryViewItem {
  id: number;
  path: string;
  title: string;
  kind: string;
  year: number | null;
  season: number | null;
  episode: number | null;
  durationSec: number | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  rating: number;
  watched: boolean;
  favourite: boolean;
  missing: boolean;
  tags: Record<string, string>;
}
export const MUSIC_VIDEO_PATH = /(^|[/\\ _-])(music[ _-]?videos?|mv|mtv|vevo)([/\\ _-]|$)/i;
export const MUSIC_VIDEO_TITLE =
  /\b(official\s+(music\s+)?video|official\s+audio|lyric\s+video|music\s+video|\(mv\)|\[mv\])\b/i;
export interface ShowGroup {
  title: string;
  seasons: Array<{ season: number; episodes: LibraryViewItem[]; missingEpisodes: number[] }>;
  episodeCount: number;
  watchedCount: number;
}
export const SEQUEL_SUFFIX =
  /\s*(?:[:\-–]\s*.+|\b(?:part|chapter|episode|vol(?:ume)?\.?)\s*(?:\d+|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten)\b|\b(?:ii|iii|iv|v|vi|vii|viii|ix|x)\b|\b\d{1,2}\b)\s*$/i;
export interface CollectionGroup {
  name: string;
  items: LibraryViewItem[];
}
export interface DuplicateGroup {
  reason: 'same-size-duration' | 'same-title-duration' | 'same-hash';
  items: LibraryViewItem[];
}
export type ResolutionBucket = 'sd' | 'hd' | 'full-hd' | 'uhd' | 'unknown';
export interface LibraryBrowseFilter {
  view?: LibraryView | 'all' | undefined;
  genre?: string | undefined;
  yearFrom?: number | undefined;
  yearTo?: number | undefined;
  minRating?: number | undefined;
  watched?: 'all' | 'watched' | 'unwatched' | undefined;
  resolution?: ResolutionBucket | 'all' | undefined;
  search?: string | undefined;
}
export type LibrarySort = 'title' | 'year' | 'rating' | 'duration' | 'size' | 'recent';
export const POSTER_NAMES = [
  'poster',
  'folder',
  'cover',
  'movie',
  'front',
  'thumb',
  'fanart',
  'backdrop',
  'banner',
];
export const IMAGE_EXTENSIONS = new Set(REGISTRY_IMAGE_EXTENSIONS.map((ext) => `.${ext}`));
/** Rich stream detail as probed (slice 14 extends the probe). */
export interface MediaStreamDetail {
  index: number;
  kind: 'video' | 'audio' | 'subtitle' | 'attachment' | 'data';
  codec: string;
  profile: string | null;
  level: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  pixFmt: string | null;
  bitDepth: number | null;
  colorSpace: string | null;
  colorTransfer: string | null;
  colorPrimaries: string | null;
  channels: number | null;
  channelLayout: string | null;
  sampleRate: number | null;
  bitrate: number | null;
  language: string | null;
  title: string | null;
  isDefault: boolean;
  isForced: boolean;
  attachedPic: boolean;
  filename: string | null;
  mimetype: string | null;
}
export const TAG_LABELS: Record<string, string> = {
  title: 'Title',
  artist: 'Artist',
  album: 'Album',
  album_artist: 'Album artist',
  genre: 'Genre',
  date: 'Year',
  year: 'Year',
  comment: 'Comment',
  copyright: 'Copyright',
  encoder: 'Encoder',
  description: 'Description',
  synopsis: 'Synopsis',
  show: 'Show',
  episode_id: 'Episode',
  network: 'Network',
  publisher: 'Publisher',
  language: 'Language',
  creation_time: 'Created',
};
export const EDITABLE_TAG_KEYS = [
  'title',
  'artist',
  'album',
  'genre',
  'date',
  'comment',
  'copyright',
  'description',
] as const;
export interface PlaybackSample {
  atSec: number;
  bitrateBps: number | null;
  bufferSec: number;
  decodedFrames: number;
  droppedFrames: number;
}
export interface PlaybackStatistics {
  decodedFrames: number;
  droppedFrames: number;
  droppedPercent: number;
  averageBitrateBps: number | null;
  peakBitrateBps: number | null;
  bufferHealth: 'healthy' | 'low' | 'critical' | 'unknown';
  bitrateGraph: Array<{ atSec: number; bitrateBps: number }>;
}
export interface LibraryExport {
  version: 1;
  exportedAt: string;
  items: Array<Record<string, unknown>>;
  playlists: Array<Record<string, unknown>>;
  bookmarks: Array<Record<string, unknown>>;
}
