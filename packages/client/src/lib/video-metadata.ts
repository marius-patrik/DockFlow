/** Pure video library-views + metadata engine (slice 14, parity
 * §12 remainder + §13): library view classification (movies / shows /
 * music videos / other), season-episode grouping, collections/sets,
 * duplicate detection, browse filter/sort, poster-art candidate
 * ranking, media-information formatting (container, streams, codec /
 * audio detail, tags, chapters), playback statistics (decoded/dropped
 * frames, bitrate graph, buffer health), checksum verification and
 * library database export/import validation. Server + client share
 * these; no I/O here. */
import { stripStreamUrlCredentials } from './video-privacy';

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

const MUSIC_VIDEO_PATH = /(^|[/\\ _-])(music[ _-]?videos?|mv|mtv|vevo)([/\\ _-]|$)/i;
const MUSIC_VIDEO_TITLE =
  /\b(official\s+(music\s+)?video|official\s+audio|lyric\s+video|music\s+video|\(mv\)|\[mv\])\b/i;

/** Which library view an item belongs to. Music-video detection uses
 * path folders, title markers and genre/artist tags; shows are
 * SxxExx items; movies are year-tagged features. */
export function classifyLibraryView(item: LibraryViewItem): LibraryView {
  const genre = (item.tags.genre ?? '').toLowerCase();
  if (
    MUSIC_VIDEO_PATH.test(item.path) ||
    MUSIC_VIDEO_TITLE.test(item.title) ||
    genre === 'music video' ||
    (item.tags.artist &&
      item.durationSec !== null &&
      item.durationSec <= 900 &&
      item.kind === 'other')
  )
    return 'music-videos';
  if (item.kind === 'show' || (item.season !== null && item.episode !== null)) return 'shows';
  if (item.kind === 'movie' || item.year !== null) return 'movies';
  return 'other';
}

export interface ShowGroup {
  title: string;
  seasons: Array<{ season: number; episodes: LibraryViewItem[]; missingEpisodes: number[] }>;
  episodeCount: number;
  watchedCount: number;
}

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

const SEQUEL_SUFFIX =
  /\s*(?:[:\-–]\s*.+|\b(?:part|chapter|episode|vol(?:ume)?\.?)\s*(?:\d+|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten)\b|\b(?:ii|iii|iv|v|vi|vii|viii|ix|x)\b|\b\d{1,2}\b)\s*$/i;

/** Collection/set name for a movie: explicit collection tag wins,
 * otherwise the franchise base title with sequel suffix stripped.
 * Returns null for standalones (caller groups only 2+). */
export function collectionName(item: LibraryViewItem): string | null {
  const tagged = item.tags.collection ?? item.tags.set ?? item.tags.franchise;
  if (tagged?.trim()) return tagged.trim();
  if (classifyLibraryView(item) !== 'movies') return null;
  const base = item.title.replace(SEQUEL_SUFFIX, '').trim();
  return base && base.toLowerCase() !== item.title.toLowerCase() ? base : null;
}

export interface CollectionGroup {
  name: string;
  items: LibraryViewItem[];
}

export function groupCollections(items: LibraryViewItem[]): CollectionGroup[] {
  const byName = new Map<string, LibraryViewItem[]>();
  for (const item of items) {
    const name = collectionName(item);
    if (!name) continue;
    const list = byName.get(name) ?? [];
    list.push(item);
    byName.set(name, list);
  }
  // The franchise's first film usually carries the bare base title
  // ("Dune" beside "Dune Part Two") — pull it into its collection.
  for (const item of items) {
    if (collectionName(item)) continue;
    const list = byName.get(item.title);
    if (list && !list.some((entry) => entry.id === item.id)) list.push(item);
  }
  return [...byName.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([name, list]) => ({
      name,
      items: [...list].sort(
        (a, b) => (a.year ?? 0) - (b.year ?? 0) || a.title.localeCompare(b.title),
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface DuplicateGroup {
  reason: 'same-size-duration' | 'same-title-duration' | 'same-hash';
  items: LibraryViewItem[];
}

function normalizedTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Duplicate detection: identical size+duration, identical normalized
 * title with duration within 2 s, or identical content hash when the
 * caller supplies hashes by item id. Each item joins at most one
 * group (hash wins, then size, then title). */
export function findDuplicates(
  items: LibraryViewItem[],
  hashes: Record<number, string> = {},
): DuplicateGroup[] {
  const claimed = new Set<number>();
  const groups: DuplicateGroup[] = [];
  const collect = (
    reason: DuplicateGroup['reason'],
    keyOf: (item: LibraryViewItem) => string | null,
  ) => {
    const byKey = new Map<string, LibraryViewItem[]>();
    for (const item of items) {
      if (claimed.has(item.id) || item.missing) continue;
      const key = keyOf(item);
      if (!key) continue;
      const list = byKey.get(key) ?? [];
      list.push(item);
      byKey.set(key, list);
    }
    for (const list of byKey.values()) {
      if (list.length < 2) continue;
      for (const item of list) claimed.add(item.id);
      groups.push({ reason, items: list });
    }
  };
  collect('same-hash', (item) => hashes[item.id] ?? null);
  collect('same-size-duration', (item) =>
    item.sizeBytes && item.durationSec ? `${item.sizeBytes}:${item.durationSec}` : null,
  );
  // Title groups need a duration tolerance, not a bucket key:
  // 200 s and 201 s are duplicates, 200 s and 260 s are not.
  const byTitle = new Map<string, LibraryViewItem[]>();
  for (const item of items) {
    if (claimed.has(item.id) || item.missing || !item.durationSec) continue;
    const key = normalizedTitle(item.title);
    const list = byTitle.get(key) ?? [];
    list.push(item);
    byTitle.set(key, list);
  }
  for (const list of byTitle.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => (a.durationSec ?? 0) - (b.durationSec ?? 0));
    let cluster: LibraryViewItem[] = [];
    const flush = () => {
      if (cluster.length >= 2) {
        for (const item of cluster) claimed.add(item.id);
        groups.push({ reason: 'same-title-duration', items: cluster });
      }
      cluster = [];
    };
    for (const item of sorted) {
      const first = cluster[0];
      if (first && (item.durationSec ?? 0) - (first.durationSec ?? 0) > 2) flush();
      cluster.push(item);
    }
    flush();
  }
  return groups;
}

export type ResolutionBucket = 'sd' | 'hd' | 'full-hd' | 'uhd' | 'unknown';

export function resolutionBucket(height: number | null): ResolutionBucket {
  if (!height) return 'unknown';
  if (height >= 1800) return 'uhd';
  if (height >= 900) return 'full-hd';
  if (height >= 600) return 'hd';
  return 'sd';
}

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

export function browseLibrary(
  items: LibraryViewItem[],
  filter: LibraryBrowseFilter = {},
  sort: LibrarySort = 'title',
): LibraryViewItem[] {
  const search = filter.search?.trim().toLowerCase();
  const rows = items.filter((item) => {
    if (filter.view && filter.view !== 'all' && classifyLibraryView(item) !== filter.view)
      return false;
    if (filter.genre && (item.tags.genre ?? '').toLowerCase() !== filter.genre.toLowerCase())
      return false;
    if (filter.yearFrom !== undefined && (item.year === null || item.year < filter.yearFrom))
      return false;
    if (filter.yearTo !== undefined && (item.year === null || item.year > filter.yearTo))
      return false;
    if (filter.minRating !== undefined && item.rating < filter.minRating) return false;
    if (filter.watched === 'watched' && !item.watched) return false;
    if (filter.watched === 'unwatched' && item.watched) return false;
    if (
      filter.resolution &&
      filter.resolution !== 'all' &&
      resolutionBucket(item.height) !== filter.resolution
    )
      return false;
    if (search && !`${item.title} ${item.path}`.toLowerCase().includes(search)) return false;
    return true;
  });
  const byTitle = (a: LibraryViewItem, b: LibraryViewItem) => a.title.localeCompare(b.title);
  switch (sort) {
    case 'year':
      rows.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || byTitle(a, b));
      break;
    case 'rating':
      rows.sort((a, b) => b.rating - a.rating || byTitle(a, b));
      break;
    case 'duration':
      rows.sort((a, b) => (b.durationSec ?? 0) - (a.durationSec ?? 0) || byTitle(a, b));
      break;
    case 'size':
      rows.sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0) || byTitle(a, b));
      break;
    default:
      rows.sort(byTitle);
  }
  return rows;
}

export function libraryFacets(items: LibraryViewItem[]): {
  views: Record<LibraryView, number>;
  genres: string[];
  years: number[];
  resolutions: Record<ResolutionBucket, number>;
} {
  const views: Record<LibraryView, number> = {
    movies: 0,
    shows: 0,
    'music-videos': 0,
    other: 0,
  };
  const resolutions: Record<ResolutionBucket, number> = {
    sd: 0,
    hd: 0,
    'full-hd': 0,
    uhd: 0,
    unknown: 0,
  };
  const genres = new Set<string>();
  const years = new Set<number>();
  for (const item of items) {
    views[classifyLibraryView(item)] += 1;
    resolutions[resolutionBucket(item.height)] += 1;
    if (item.tags.genre) genres.add(item.tags.genre);
    if (item.year) years.add(item.year);
  }
  return {
    views,
    genres: [...genres].sort(),
    years: [...years].sort((a, b) => b - a),
    resolutions,
  };
}

const POSTER_NAMES = [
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
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp']);

/** Rank folder-art candidates for a media file: same-stem image first,
 * then poster/folder/cover conventions, then any image. Returns the
 * candidate file names best-first. */
export function rankPosterCandidates(mediaFileName: string, folderFiles: string[]): string[] {
  const stem = mediaFileName.replace(/\.[^.]+$/, '').toLowerCase();
  const scored: Array<{ name: string; score: number }> = [];
  for (const file of folderFiles) {
    const dot = file.lastIndexOf('.');
    if (dot < 0) continue;
    const ext = file.slice(dot).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(ext)) continue;
    const base = file.slice(0, dot).toLowerCase();
    let score = 0;
    if (base === stem) score = 100;
    else if (base === `${stem}-poster` || base === `${stem}_poster`) score = 95;
    else {
      const index = POSTER_NAMES.indexOf(base);
      if (index >= 0) score = 90 - index;
      else if (base.includes('poster') || base.includes('cover')) score = 50;
      else score = 10;
    }
    scored.push({ name: file, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map((s) => s.name);
}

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

export function isHdrStream(stream: MediaStreamDetail): boolean {
  const transfer = (stream.colorTransfer ?? '').toLowerCase();
  return (
    transfer.includes('smpte2084') ||
    transfer.includes('arib-std-b67') ||
    (stream.colorPrimaries ?? '').toLowerCase().includes('bt2020')
  );
}

export function formatBitrate(bps: number | null): string {
  if (!bps || bps <= 0) return '—';
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(2)} Mb/s`;
  if (bps >= 1_000) return `${Math.round(bps / 1_000)} kb/s`;
  return `${bps} b/s`;
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes < 0) return '—';
  const units = ['B', 'kB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${units[unit]}`;
}

export function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return '—';
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

/** One-line detail per stream for the media-information dialog. */
export function describeStream(stream: MediaStreamDetail): string {
  const parts: string[] = [`#${stream.index}`, stream.kind, stream.codec];
  if (stream.profile)
    parts.push(stream.level ? `${stream.profile}@L${stream.level}` : stream.profile);
  if (stream.kind === 'video' && !stream.attachedPic) {
    if (stream.width && stream.height) parts.push(`${stream.width}×${stream.height}`);
    if (stream.fps) parts.push(`${stream.fps} fps`);
    if (stream.pixFmt) parts.push(stream.pixFmt);
    if (stream.bitDepth) parts.push(`${stream.bitDepth}-bit`);
    if (isHdrStream(stream)) parts.push('HDR');
    else if (stream.colorSpace) parts.push(stream.colorSpace);
  }
  if (stream.kind === 'audio') {
    if (stream.channelLayout) parts.push(stream.channelLayout);
    else if (stream.channels) parts.push(`${stream.channels}ch`);
    if (stream.sampleRate) parts.push(`${(stream.sampleRate / 1000).toFixed(1)} kHz`);
  }
  if (stream.bitrate) parts.push(formatBitrate(stream.bitrate));
  if (stream.language) parts.push(stream.language);
  if (stream.title) parts.push(`“${stream.title}”`);
  if (stream.attachedPic) parts.push('cover art');
  if (stream.filename) parts.push(stream.filename);
  if (stream.isDefault) parts.push('default');
  if (stream.isForced) parts.push('forced');
  return parts.join(' · ');
}

const TAG_LABELS: Record<string, string> = {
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

/** Normalised tag rows for display: known labels first in a stable
 * order, remaining tags alphabetical, empties dropped. */
export function normalizeTags(
  tags: Record<string, string>,
): Array<{ key: string; label: string; value: string }> {
  const order = Object.keys(TAG_LABELS);
  const rows = Object.entries(tags)
    .filter(([, value]) => value.trim().length > 0)
    .map(([rawKey, value]) => {
      const key = rawKey.toLowerCase();
      return { key, label: TAG_LABELS[key] ?? rawKey, value: value.trim() };
    });
  rows.sort((a, b) => {
    const ai = order.indexOf(a.key);
    const bi = order.indexOf(b.key);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    return a.label.localeCompare(b.label);
  });
  return rows;
}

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

export function normalizeTagPatch(
  patch: Record<string, string>,
): Array<{ key: string; value: string }> {
  const allowed = new Set<string>(EDITABLE_TAG_KEYS);
  return Object.entries(patch)
    .filter(([key]) => allowed.has(key.toLowerCase()))
    .map(([key, value]) => ({ key: key.toLowerCase(), value: value.slice(0, 1024) }));
}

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

/** Statistics from player samples: frame counters are cumulative, so
 * totals are the last sample; bitrate graph is downsampled to at most
 * `graphPoints` buckets (bucket max, so spikes stay visible). */
export function playbackStatistics(
  samples: PlaybackSample[],
  graphPoints = 48,
): PlaybackStatistics {
  const sorted = [...samples].sort((a, b) => a.atSec - b.atSec);
  const last = sorted[sorted.length - 1];
  const decoded = last?.decodedFrames ?? 0;
  const dropped = last?.droppedFrames ?? 0;
  const bitrates = sorted.map((s) => s.bitrateBps).filter((b): b is number => b !== null && b > 0);
  const buffer = last?.bufferSec;
  const graph: Array<{ atSec: number; bitrateBps: number }> = [];
  const withBitrate = sorted.filter((s) => s.bitrateBps !== null && s.bitrateBps > 0);
  if (withBitrate.length > 0) {
    const bucketSize = Math.max(1, Math.ceil(withBitrate.length / graphPoints));
    for (let i = 0; i < withBitrate.length; i += bucketSize) {
      const bucket = withBitrate.slice(i, i + bucketSize);
      const first = bucket[0];
      if (!first) continue;
      graph.push({
        atSec: first.atSec,
        bitrateBps: Math.max(...bucket.map((s) => s.bitrateBps ?? 0)),
      });
    }
  }
  return {
    decodedFrames: decoded,
    droppedFrames: dropped,
    droppedPercent: decoded + dropped > 0 ? (dropped / (decoded + dropped)) * 100 : 0,
    averageBitrateBps:
      bitrates.length > 0
        ? Math.round(bitrates.reduce((a, b) => a + b, 0) / bitrates.length)
        : null,
    peakBitrateBps: bitrates.length > 0 ? Math.max(...bitrates) : null,
    bufferHealth:
      buffer === undefined
        ? 'unknown'
        : buffer >= 10
          ? 'healthy'
          : buffer >= 3
            ? 'low'
            : 'critical',
    bitrateGraph: graph,
  };
}

export function verifyChecksum(
  actualSha256: string,
  expected: string | null | undefined,
): { status: 'match' | 'mismatch' | 'unknown'; actual: string; expected: string | null } {
  const actual = actualSha256.toLowerCase();
  const exp = expected?.trim().toLowerCase() || null;
  if (!exp) return { status: 'unknown', actual, expected: null };
  return { status: exp === actual ? 'match' : 'mismatch', actual, expected: exp };
}

export interface LibraryExport {
  version: 1;
  exportedAt: string;
  items: Array<Record<string, unknown>>;
  playlists: Array<Record<string, unknown>>;
  bookmarks: Array<Record<string, unknown>>;
}

function stripRecordPaths(record: Record<string, unknown>): Record<string, unknown> {
  const out = { ...record };
  if (typeof out.path === 'string') out.path = stripStreamUrlCredentials(out.path);
  if (Array.isArray(out.paths)) {
    out.paths = out.paths.map((path) =>
      typeof path === 'string' ? stripStreamUrlCredentials(path) : path,
    );
  }
  return out;
}

/** Library export is a portable file: item/playlist/bookmark paths
 * carry no userinfo or signed/token parameters. */
export function serializeLibraryExport(
  items: Array<Record<string, unknown>>,
  playlists: Array<Record<string, unknown>>,
  bookmarks: Array<Record<string, unknown>>,
  exportedAt = new Date().toISOString(),
): LibraryExport {
  return {
    version: 1,
    exportedAt,
    items: items.map(stripRecordPaths),
    playlists: playlists.map(stripRecordPaths),
    bookmarks: bookmarks.map(stripRecordPaths),
  };
}

/** Validate a library import payload; returns sanitised rows or throws
 * with a named reason. Unknown fields are dropped, caps enforced. */
export function parseLibraryImport(payload: unknown): {
  items: Array<{
    path: string;
    title: string;
    kind: string;
    year: number | null;
    season: number | null;
    episode: number | null;
    durationSec: number | null;
    watched: boolean;
    favourite: boolean;
    rating: number;
    playCount: number;
    positionSec: number;
  }>;
  playlists: Array<{ name: string; paths: string[] }>;
  bookmarks: Array<{ path: string; positionSec: number; name: string }>;
} {
  if (typeof payload !== 'object' || payload === null)
    throw new Error('Library import must be a JSON object');
  const root = payload as Record<string, unknown>;
  if (root.version !== 1) throw new Error('Unsupported library export version');
  const rawItems = Array.isArray(root.items) ? root.items.slice(0, 10_000) : [];
  const items = rawItems.flatMap((raw) => {
    if (typeof raw !== 'object' || raw === null) return [];
    const row = raw as Record<string, unknown>;
    if (typeof row.path !== 'string' || !row.path) return [];
    const num = (value: unknown): number | null =>
      typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;
    // Imported paths persist (and seed the title fallback): strip
    // signed/token parts before either use.
    const cleanPath = stripStreamUrlCredentials(row.path).slice(0, 1024);
    return [
      {
        path: cleanPath,
        title: typeof row.title === 'string' && row.title ? row.title.slice(0, 512) : cleanPath,
        kind: typeof row.kind === 'string' ? row.kind.slice(0, 32) : 'other',
        year: num(row.year),
        season: num(row.season),
        episode: num(row.episode),
        durationSec: num(row.durationSec),
        watched: row.watched === true,
        favourite: row.favourite === true,
        rating: Math.min(5, Math.max(0, num(row.rating) ?? 0)),
        playCount: Math.max(0, num(row.playCount) ?? 0),
        positionSec: Math.max(0, num(row.positionSec) ?? 0),
      },
    ];
  });
  const rawPlaylists = Array.isArray(root.playlists) ? root.playlists.slice(0, 500) : [];
  const playlists = rawPlaylists.flatMap((raw) => {
    if (typeof raw !== 'object' || raw === null) return [];
    const row = raw as Record<string, unknown>;
    if (typeof row.name !== 'string' || !row.name) return [];
    const paths = Array.isArray(row.paths)
      ? [
          ...new Set(
            row.paths
              .filter((p): p is string => typeof p === 'string')
              .map((p) => stripStreamUrlCredentials(p)),
          ),
        ].slice(0, 10_000)
      : [];
    return [{ name: row.name.slice(0, 256), paths }];
  });
  const rawBookmarks = Array.isArray(root.bookmarks) ? root.bookmarks.slice(0, 10_000) : [];
  const bookmarks = rawBookmarks.flatMap((raw) => {
    if (typeof raw !== 'object' || raw === null) return [];
    const row = raw as Record<string, unknown>;
    if (typeof row.path !== 'string' || typeof row.positionSec !== 'number') return [];
    return [
      {
        path: stripStreamUrlCredentials(row.path).slice(0, 1024),
        positionSec: Math.max(0, Math.round(row.positionSec)),
        name: typeof row.name === 'string' ? row.name.slice(0, 256) : '',
      },
    ];
  });
  return { items, playlists, bookmarks };
}
