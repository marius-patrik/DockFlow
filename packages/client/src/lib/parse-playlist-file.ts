import {
  CSV_COLUMNS,
  MAX_ENTRIES,
  type ParsedPlaylistFile,
  type PlaylistEntry,
} from '@dockflow/plugin-music/functions/music-playlist-io';
import { detectPlaylistFormat } from './detect-playlist-format';
import { entry } from './music-playlist-io-entry';
import { itunesPlaylists } from './music-playlist-io-itunes-playlists';
import { itunesTracks } from './music-playlist-io-itunes-tracks';
import { jsonEntry } from './music-playlist-io-json-entry';
import { parseCsvRows } from './music-playlist-io-parse-csv-rows';
import { splitArtistTitle } from './music-playlist-io-split-artist-title';
import { titleFromLocation } from './music-playlist-io-title-from-location';
import { xmlTag } from './music-playlist-io-xml-tag';
import { resolvePlaylistLocation } from './resolve-playlist-location';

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

function parseItunesXml(content: string): ParsedPlaylistFile {
  const tracks = itunesTracks(content);
  const playlists = itunesPlaylists(content, tracks);
  if (playlists.length === 0) {
    playlists.push({ name: null, entries: [...tracks.values()].slice(0, MAX_ENTRIES) });
  }
  return { format: 'itunes-xml', playlists };
}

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
