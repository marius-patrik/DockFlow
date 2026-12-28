/**
 * Music slice 14: playlist import/export + playlist tools (pure logic).
 *
 * Parses playlist files and tracklists (M3U/M3U8, PLS, XSPF, CSV/TSV
 * exports from Spotify/Apple Music tooling, JSON, plain-text
 * "Artist - Title" lists, and iTunes/Music library XML with its
 * embedded playlists), matches entries against the owned library
 * (ISRC, file location, normalised artist/title/album/duration) with a
 * confidence score per entry, and exports XSPF/PLS. Merge, dedupe,
 * permanent sort, in-playlist filter, stats and cover-collage helpers
 * live here too so server procedures and the panel share one engine.
 * No new dependencies; XML/plist parsing is bounded regex extraction
 * over size-capped input enforced by the server procedure.
 */

export const PLAYLIST_FILE_FORMATS = [
  'm3u',
  'pls',
  'xspf',
  'csv',
  'json',
  'text',
  'itunes-xml',
] as const;
export type PlaylistFileFormat = (typeof PLAYLIST_FILE_FORMATS)[number];

export interface PlaylistEntry {
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc: string | null;
  /** Path or URL as written in the file (relative paths resolved when a base path is given). */
  location: string | null;
}

export interface ParsedPlaylist {
  name: string | null;
  entries: PlaylistEntry[];
}

export interface ParsedPlaylistFile {
  format: PlaylistFileFormat;
  playlists: ParsedPlaylist[];
}

export interface MatchableTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc?: string | null;
  location?: string | null;
}

export type PlaylistMatchMethod = 'isrc' | 'location' | 'artist-title' | 'title';

export interface PlaylistEntryMatch {
  entry: PlaylistEntry;
  trackId: number | null;
  /** 0-100; entries below the match threshold report trackId null. */
  confidence: number;
  method: PlaylistMatchMethod | null;
}

const MAX_ENTRIES = 5000;
const MAX_PLAYLISTS = 50;

function entry(partial: Partial<PlaylistEntry>): PlaylistEntry {
  return {
    title: (partial.title ?? '').trim(),
    artist: (partial.artist ?? '').trim(),
    album: (partial.album ?? '').trim(),
    durationMs:
      partial.durationMs != null && Number.isFinite(partial.durationMs) && partial.durationMs > 0
        ? Math.round(partial.durationMs)
        : null,
    isrc: partial.isrc?.trim() ? partial.isrc.trim().toUpperCase() : null,
    location: partial.location?.trim() ? partial.location.trim() : null,
  };
}

function decodeXml(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

/** Join a relative playlist location onto the folder the file came from. */
export function resolvePlaylistLocation(location: string, basePath?: string | null): string {
  if (!basePath || /^[a-z][a-z0-9+.-]*:/i.test(location) || location.startsWith('/')) {
    return location;
  }
  const base = basePath.replace(/[\\/]+$/, '');
  const joined = `${base}/${location.replace(/\\/g, '/')}`;
  const parts: string[] = [];
  for (const part of joined.split('/')) {
    if (part === '.' || part === '') {
      if (parts.length === 0 && joined.startsWith('/')) parts.push('');
      continue;
    }
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/') || location;
}

function splitArtistTitle(text: string): { artist: string; title: string } {
  const cleaned = text.replace(/^\s*\d{1,3}[.)]\s+/, '').trim();
  const dash = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dash) return { artist: (dash[1] ?? '').trim(), title: (dash[2] ?? '').trim() };
  const by = cleaned.match(/^(.+?)\s+by\s+(.+)$/i);
  if (by) return { artist: (by[2] ?? '').trim(), title: (by[1] ?? '').trim() };
  return { artist: '', title: cleaned };
}

function titleFromLocation(location: string): { artist: string; title: string } {
  const base = location.split(/[\\/]/).pop() ?? location;
  let name = base.replace(/\.[a-z0-9]{2,5}$/i, '');
  try {
    name = decodeURIComponent(name);
  } catch {
    // keep the raw name
  }
  name = name
    .replace(/^\d{1,3}[\s._-]+/, '')
    .replace(/_/g, ' ')
    .trim();
  return splitArtistTitle(name);
}

function parseM3u(content: string, basePath?: string | null): ParsedPlaylistFile {
  let name: string | null = null;
  const entries: PlaylistEntry[] = [];
  let pending: Partial<PlaylistEntry> | null = null;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#PLAYLIST:')) {
      name = line.slice('#PLAYLIST:'.length).trim() || name;
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      const match = line.match(/^#EXTINF:\s*(-?\d+(?:\.\d+)?)[^,]*,\s*(.*)$/);
      const seconds = match ? Number.parseFloat(match[1] ?? '') : -1;
      const label = match?.[2]?.trim() ?? '';
      const { artist, title } = label ? splitArtistTitle(label) : { artist: '', title: '' };
      pending = {
        artist,
        title,
        durationMs: seconds > 0 ? seconds * 1000 : null,
      };
      continue;
    }
    if (line.startsWith('#')) continue;
    const location = resolvePlaylistLocation(line, basePath);
    const fromFile = titleFromLocation(line);
    entries.push(
      entry({
        ...pending,
        title: pending?.title || fromFile.title,
        artist: pending?.artist || fromFile.artist,
        location,
      }),
    );
    pending = null;
    if (entries.length >= MAX_ENTRIES) break;
  }
  return { format: 'm3u', playlists: [{ name, entries }] };
}

function parsePls(content: string, basePath?: string | null): ParsedPlaylistFile {
  const files = new Map<number, Partial<PlaylistEntry>>();
  for (const rawLine of content.split(/\r?\n/)) {
    const match = rawLine.trim().match(/^(file|title|length)(\d+)\s*=\s*(.*)$/i);
    if (!match) continue;
    const index = Number.parseInt(match[2] ?? '', 10);
    const current = files.get(index) ?? {};
    if ((match[1] ?? '').toLowerCase() === 'file') current.location = (match[3] ?? '').trim();
    else if ((match[1] ?? '').toLowerCase() === 'title') {
      const { artist, title } = splitArtistTitle((match[3] ?? '').trim());
      current.artist = artist;
      current.title = title;
    } else {
      const seconds = Number.parseFloat(match[3] ?? '');
      current.durationMs = seconds > 0 ? seconds * 1000 : null;
    }
    files.set(index, current);
  }
  const entries = [...files.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(0, MAX_ENTRIES)
    .map(([, partial]) => {
      const fromFile = partial.location ? titleFromLocation(partial.location) : null;
      return entry({
        ...partial,
        title: partial.title || fromFile?.title || '',
        artist: partial.artist || fromFile?.artist || '',
        location: partial.location ? resolvePlaylistLocation(partial.location, basePath) : null,
      });
    })
    .filter((item) => item.title || item.location);
  return { format: 'pls', playlists: [{ name: null, entries }] };
}

function xmlTag(block: string, tag: string): string | null {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? decodeXml(match[1] ?? '') : null;
}

function parseXspf(content: string, basePath?: string | null): ParsedPlaylistFile {
  const head = content.split(/<trackList/i)[0] ?? '';
  const name = xmlTag(head, 'title');
  const entries: PlaylistEntry[] = [];
  for (const match of content.matchAll(/<track(?:\s[^>]*)?>([\s\S]*?)<\/track>/gi)) {
    const block = match[1] ?? '';
    const duration = Number.parseFloat(xmlTag(block, 'duration') ?? '');
    const identifier = xmlTag(block, 'identifier');
    const location = xmlTag(block, 'location');
    entries.push(
      entry({
        title: xmlTag(block, 'title') ?? '',
        artist: xmlTag(block, 'creator') ?? '',
        album: xmlTag(block, 'album') ?? '',
        durationMs: Number.isFinite(duration) && duration > 0 ? duration : null,
        isrc: identifier?.match(/isrc[:/]([A-Za-z0-9-]{5,})/i)?.[1] ?? null,
        location: location ? resolvePlaylistLocation(location, basePath) : null,
      }),
    );
    if (entries.length >= MAX_ENTRIES) break;
  }
  return { format: 'xspf', playlists: [{ name, entries }] };
}

/** Minimal plist value reader for the flat dicts iTunes XML uses. */
function plistDictValues(block: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const match of block.matchAll(
    /<key>([^<]+)<\/key>\s*<(string|integer|real|date)>([^<]*)<\/\2>/g,
  )) {
    values.set(decodeXml(match[1] ?? ''), decodeXml(match[3] ?? ''));
  }
  return values;
}

function itunesLocation(raw: string | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith('file://')) return raw;
  try {
    return decodeURIComponent(new URL(raw).pathname);
  } catch {
    return raw.replace(/^file:\/\//, '');
  }
}

function itunesTracks(content: string): Map<string, PlaylistEntry> {
  const tracks = new Map<string, PlaylistEntry>();
  const section = content.match(/<key>Tracks<\/key>\s*<dict>([\s\S]*?)<key>Playlists<\/key>/);
  for (const match of (section?.[1] ?? content).matchAll(
    /<key>(\d+)<\/key>\s*<dict>([\s\S]*?)<\/dict>/g,
  )) {
    const values = plistDictValues(match[2] ?? '');
    if (!values.get('Name') && !values.get('Location')) continue;
    const totalTime = Number.parseFloat(values.get('Total Time') ?? '');
    tracks.set(
      match[1] ?? '',
      entry({
        title: values.get('Name') ?? '',
        artist: values.get('Artist') ?? values.get('Album Artist') ?? '',
        album: values.get('Album') ?? '',
        durationMs: Number.isFinite(totalTime) && totalTime > 0 ? totalTime : null,
        location: itunesLocation(values.get('Location')),
      }),
    );
  }
  return tracks;
}

function itunesPlaylists(content: string, tracks: Map<string, PlaylistEntry>): ParsedPlaylist[] {
  const playlists: ParsedPlaylist[] = [];
  const at = content.indexOf('<key>Playlists</key>');
  if (at < 0) return playlists;
  // Split top-level playlist dicts by their Name key; nested item dicts
  // only carry Track ID, so a flat scan in document order is enough.
  for (const chunk of content.slice(at).split(/(?=<dict>\s*<key>Name<\/key>)/)) {
    const name = chunk.match(/<key>Name<\/key>\s*<string>([^<]*)<\/string>/);
    if (!name) continue;
    const playlistName = decodeXml(name[1] ?? '');
    if (/^(Library|Music|Downloaded|Purchased)$/i.test(playlistName)) continue;
    const entries: PlaylistEntry[] = [];
    for (const item of chunk.matchAll(/<key>Track ID<\/key>\s*<integer>(\d+)<\/integer>/g)) {
      const found = tracks.get(item[1] ?? '');
      if (found) entries.push(found);
      if (entries.length >= MAX_ENTRIES) break;
    }
    if (entries.length > 0) playlists.push({ name: playlistName, entries });
    if (playlists.length >= MAX_PLAYLISTS) break;
  }
  return playlists;
}

function parseItunesXml(content: string): ParsedPlaylistFile {
  const tracks = itunesTracks(content);
  const playlists = itunesPlaylists(content, tracks);
  if (playlists.length === 0) {
    playlists.push({ name: null, entries: [...tracks.values()].slice(0, MAX_ENTRIES) });
  }
  return { format: 'itunes-xml', playlists };
}

function parseCsvRows(content: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    if (quoted) {
      if (char === '"') {
        if (content[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && content[index + 1] === '\n') index += 1;
      row.push(cell);
      cell = '';
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

const CSV_COLUMNS: Array<[keyof PlaylistEntry, RegExp]> = [
  ['title', /^(track\s*name|title|name|song|track)$/i],
  ['artist', /^(artist\s*name\(s\)|artist\s*name|artist|artists|performer)$/i],
  ['album', /^(album\s*name|album)$/i],
  ['isrc', /^isrc$/i],
  ['location', /^(location|path|file|uri|url|track\s*uri)$/i],
];

function parseCsv(content: string): ParsedPlaylistFile {
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  const delimiter =
    ['\t', ';', ','].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0] ?? '';
  const rows = parseCsvRows(content, delimiter);
  if (rows.length === 0) return { format: 'csv', playlists: [{ name: null, entries: [] }] };
  const header = (rows[0] ?? []).map((cell) => cell.trim());
  const columnFor = new Map<keyof PlaylistEntry, number>();
  let durationColumn = -1;
  let durationIsMs = true;
  header.forEach((cell, index) => {
    for (const [field, pattern] of CSV_COLUMNS) {
      if (pattern.test(cell) && !columnFor.has(field)) columnFor.set(field, index);
    }
    if (/duration/i.test(cell)) {
      durationColumn = index;
      durationIsMs = /ms|millisecond/i.test(cell) || !/sec|s$/i.test(cell);
    }
  });
  const hasHeader = columnFor.has('title') || columnFor.has('artist');
  const entries: PlaylistEntry[] = [];
  for (const row of hasHeader ? rows.slice(1) : rows) {
    const get = (field: keyof PlaylistEntry) => {
      const index = columnFor.get(field);
      return index == null ? '' : (row[index] ?? '').trim();
    };
    let title = get('title');
    let artist = get('artist');
    if (!hasHeader) {
      // Headerless exports are "Artist, Title" or a single label column.
      if (row.length >= 2) [artist, title] = [(row[0] ?? '').trim(), (row[1] ?? '').trim()];
      else ({ artist, title } = splitArtistTitle(row[0] ?? ''));
    }
    const rawDuration =
      durationColumn >= 0 ? Number.parseFloat(row[durationColumn] ?? '') : Number.NaN;
    const location = get('location');
    entries.push(
      entry({
        title,
        artist,
        album: get('album'),
        isrc: get('isrc') || null,
        location: location && !location.startsWith('spotify:') ? location : null,
        durationMs:
          Number.isFinite(rawDuration) && rawDuration > 0
            ? durationIsMs
              ? rawDuration
              : rawDuration * 1000
            : null,
      }),
    );
    if (entries.length >= MAX_ENTRIES) break;
  }
  return {
    format: 'csv',
    playlists: [{ name: null, entries: entries.filter((item) => item.title) }],
  };
}

function jsonEntry(value: unknown): PlaylistEntry | null {
  if (typeof value === 'string') {
    const { artist, title } = splitArtistTitle(value);
    return title ? entry({ artist, title }) : null;
  }
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const track =
    raw.track && typeof raw.track === 'object' ? (raw.track as Record<string, unknown>) : raw;
  const text = (...keys: string[]) => {
    for (const key of keys) {
      const found = track[key];
      if (typeof found === 'string' && found.trim()) return found.trim();
      if (Array.isArray(found) && found.length > 0) {
        const first = found[0] as Record<string, unknown> | string;
        if (typeof first === 'string') return first;
        if (first && typeof first.name === 'string') return first.name;
      }
      if (found && typeof found === 'object') {
        const name = (found as Record<string, unknown>).name;
        if (typeof name === 'string' && name.trim()) return name.trim();
      }
    }
    return '';
  };
  const durationRaw = track.durationMs ?? track.duration_ms ?? track.trackDurationMs;
  const durationSec = track.durationSec ?? track.duration;
  const externalIds = track.external_ids as Record<string, unknown> | undefined;
  const title = text('title', 'name', 'trackName', 'track_name', 'song');
  if (!title) return null;
  return entry({
    title,
    artist: text('artist', 'artistName', 'artist_name', 'artists', 'creator'),
    album: text('album', 'albumName', 'album_name'),
    isrc: text('isrc') || (typeof externalIds?.isrc === 'string' ? externalIds.isrc : null),
    location: text('location', 'path', 'file') || null,
    durationMs:
      typeof durationRaw === 'number'
        ? durationRaw
        : typeof durationSec === 'number'
          ? durationSec * 1000
          : null,
  });
}

function parseJson(content: string): ParsedPlaylistFile {
  const data: unknown = JSON.parse(content);
  const root = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const list = Array.isArray(data)
    ? data
    : Array.isArray(root.tracks)
      ? root.tracks
      : Array.isArray(root.items)
        ? root.items
        : Array.isArray(root.entries)
          ? root.entries
          : [];
  const entries = list
    .slice(0, MAX_ENTRIES)
    .map(jsonEntry)
    .filter((item): item is PlaylistEntry => item !== null);
  const name = typeof root.name === 'string' && root.name.trim() ? root.name.trim() : null;
  return { format: 'json', playlists: [{ name, entries }] };
}

function parseText(content: string): ParsedPlaylistFile {
  const entries: PlaylistEntry[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.includes('\t')) {
      const [artist, title, album] = line.split('\t').map((part) => part.trim());
      if (title) entries.push(entry({ artist: artist ?? '', title, album: album ?? '' }));
      continue;
    }
    const { artist, title } = splitArtistTitle(line);
    if (title) entries.push(entry({ artist: artist ?? '', title }));
    if (entries.length >= MAX_ENTRIES) break;
  }
  return { format: 'text', playlists: [{ name: null, entries }] };
}

export function detectPlaylistFormat(
  content: string,
  filename?: string | null,
): PlaylistFileFormat {
  const extension = filename?.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (extension === 'm3u' || extension === 'm3u8') return 'm3u';
  if (extension === 'pls') return 'pls';
  if (extension === 'xspf') return 'xspf';
  if (extension === 'csv' || extension === 'tsv') return 'csv';
  if (extension === 'json') return 'json';
  const head = content.slice(0, 4096);
  if (/^\s*\[playlist\]/i.test(head) || /^\s*File\d+\s*=/im.test(head)) return 'pls';
  if (/<playlist[\s>]/i.test(head) && /xspf/i.test(head)) return 'xspf';
  if (
    /<!DOCTYPE\s+plist/i.test(head) ||
    (/<plist[\s>]/i.test(head) && /<key>Tracks<\/key>/.test(content))
  ) {
    return 'itunes-xml';
  }
  if (/^\s*#EXTM3U/m.test(head) || /^\s*#EXTINF:/m.test(head)) return 'm3u';
  if (/^\s*[[{]/.test(head)) {
    try {
      JSON.parse(content);
      return 'json';
    } catch {
      // fall through to text
    }
  }
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  if (/(track\s*name|artist|title|album|isrc)/i.test(firstLine) && /[,;\t]/.test(firstLine)) {
    return 'csv';
  }
  return 'text';
}

export function parsePlaylistFile(
  content: string,
  options: { filename?: string | null; basePath?: string | null } = {},
): ParsedPlaylistFile {
  const format = detectPlaylistFormat(content, options.filename);
  switch (format) {
    case 'm3u':
      return parseM3u(content, options.basePath);
    case 'pls':
      return parsePls(content, options.basePath);
    case 'xspf':
      return parseXspf(content, options.basePath);
    case 'itunes-xml':
      return parseItunesXml(content);
    case 'csv':
      return parseCsv(content);
    case 'json':
      return parseJson(content);
    default:
      return parseText(content);
  }
}

/** Diacritics/punctuation-insensitive comparison form for matching. */
export function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\((?:feat\.?|ft\.?|featuring|with)[^)]*\)/g, ' ')
    .replace(/\[(?:explicit|clean|remaster(?:ed)?[^\]]*)\]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^the /, '');
}

function primaryArtist(artist: string): string {
  return normalizeForMatch(
    artist.split(/\s*(?:,|;|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|&|\bx\b)\s*/i)[0] ?? artist,
  );
}

function basename(location: string): string {
  let decoded = location;
  try {
    decoded = decodeURIComponent(location);
  } catch {
    // keep raw
  }
  return normalizeForMatch((decoded.split(/[\\/]/).pop() ?? '').replace(/\.[a-z0-9]{2,5}$/i, ''));
}

/**
 * Match imported entries to owned tracks. ISRC and file-location hits
 * are near-certain; normalised artist+title scores 90 (+album/duration
 * agreement); a unique exact title alone scores 70. Anything weaker is
 * reported unmatched rather than guessed into the playlist.
 */
export function matchPlaylistEntries<T extends MatchableTrack>(
  entries: PlaylistEntry[],
  tracks: T[],
): PlaylistEntryMatch[] {
  const byIsrc = new Map<string, T>();
  const byBasename = new Map<string, T[]>();
  const byArtistTitle = new Map<string, T[]>();
  const byTitle = new Map<string, T[]>();
  const push = (map: Map<string, T[]>, key: string, track: T) => {
    if (!key) return;
    const list = map.get(key);
    if (list) list.push(track);
    else map.set(key, [track]);
  };
  for (const track of tracks) {
    if (track.isrc) byIsrc.set(track.isrc.toUpperCase(), track);
    if (track.location) push(byBasename, basename(track.location), track);
    push(byArtistTitle, `${primaryArtist(track.artist)}|${normalizeForMatch(track.title)}`, track);
    push(byTitle, normalizeForMatch(track.title), track);
  }
  const pickBest = (candidates: T[] | undefined, item: PlaylistEntry): T | null => {
    if (!candidates || candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0]!;
    let best: T | null = null;
    let bestScore = -1;
    for (const candidate of candidates) {
      let score = 0;
      if (item.album && normalizeForMatch(candidate.album) === normalizeForMatch(item.album)) {
        score += 2;
      }
      if (item.durationMs && candidate.durationMs) {
        const diff = Math.abs(item.durationMs - candidate.durationMs);
        if (diff <= 2000) score += 2;
        else if (diff <= 5000) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  };
  return entries.map((item) => {
    if (item.isrc) {
      const hit = byIsrc.get(item.isrc.toUpperCase());
      if (hit) return { entry: item, trackId: hit.id, confidence: 100, method: 'isrc' };
    }
    if (item.location) {
      const hit = pickBest(byBasename.get(basename(item.location)), item);
      if (hit) return { entry: item, trackId: hit.id, confidence: 95, method: 'location' };
    }
    const artistTitle = pickBest(
      byArtistTitle.get(`${primaryArtist(item.artist)}|${normalizeForMatch(item.title)}`),
      item,
    );
    if (artistTitle && item.artist) {
      let confidence = 90;
      if (item.album && normalizeForMatch(artistTitle.album) === normalizeForMatch(item.album)) {
        confidence += 5;
      }
      if (
        item.durationMs &&
        artistTitle.durationMs &&
        Math.abs(item.durationMs - artistTitle.durationMs) <= 2000
      ) {
        confidence += 5;
      }
      return {
        entry: item,
        trackId: artistTitle.id,
        confidence: Math.min(100, confidence),
        method: 'artist-title',
      };
    }
    const titleOnly = byTitle.get(normalizeForMatch(item.title));
    if (titleOnly && titleOnly.length === 1) {
      return { entry: item, trackId: titleOnly[0]?.id ?? null, confidence: 70, method: 'title' };
    }
    return { entry: item, trackId: null, confidence: 0, method: null };
  });
}
