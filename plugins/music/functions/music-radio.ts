/**
 * Internet radio pure logic (music slice 8, .agents/requirements/music-app.md):
 * station normalisation, Radio Browser directory mapping, playlist
 * (PLS/M3U) stream extraction, and ICY now-playing metadata parsing.
 * No I/O here — the server fetches, the panel renders.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
export interface RadioStationInput {
  name: string;
  streamUrl: string;
  homepage?: string | undefined;
  favicon?: string;
  country?: string | undefined;
  language?: string | undefined;
  tags?: string;
  codec?: string;
  bitrate?: number;
  source?: 'custom' | 'radio-browser';
  externalId?: string;
}

export interface RadioDirectoryStation extends Required<Omit<RadioStationInput, 'source'>> {
  source: 'radio-browser';
  votes: number;
  clickCount: number;
  lastCheckOk: boolean;
}

/** http(s) stream/homepage URLs only; embedded credentials are refused
 * (they would leak into logs, exports, and MCP results). */
export function normalizeRadioUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (!url.hostname) return null;
    return url.href;
  } catch (error) {
    ignoreCaughtError(
      'normalize radio url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}

export function isHlsStream(streamUrl: string): boolean {
  try {
    return new URL(streamUrl).pathname.toLowerCase().endsWith('.m3u8');
  } catch (error) {
    ignoreCaughtError('check hls stream', error, 'an unparseable URL is the invalid-input outcome');
    return false;
  }
}

export function isPlaylistUrl(streamUrl: string): boolean {
  try {
    const path = new URL(streamUrl).pathname.toLowerCase();
    return path.endsWith('.pls') || (path.endsWith('.m3u') && !path.endsWith('.m3u8'));
  } catch (error) {
    ignoreCaughtError(
      'check playlist url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return false;
  }
}

function cleanText(value: unknown, max = 300): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Validate + clamp a station coming from the panel or an agent. */
export function normalizeRadioStation(input: RadioStationInput): RadioStationInput | null {
  const streamUrl = normalizeRadioUrl(input.streamUrl ?? '');
  const name = cleanText(input.name, 200);
  if (!streamUrl || !name) return null;
  const bitrate = Number(input.bitrate);
  return {
    name,
    streamUrl,
    homepage: normalizeRadioUrl(input.homepage ?? '') ?? '',
    favicon: normalizeRadioUrl(input.favicon ?? '') ?? '',
    country: cleanText(input.country, 100),
    language: cleanText(input.language, 100),
    tags: cleanText(input.tags, 500),
    codec: cleanText(input.codec, 32).toUpperCase(),
    bitrate: Number.isFinite(bitrate) && bitrate > 0 ? Math.min(Math.round(bitrate), 2000) : 0,
    source: input.source === 'radio-browser' ? 'radio-browser' : 'custom',
    externalId: cleanText(input.externalId, 64),
  };
}

/** Map one Radio Browser API station object; null when unusable. */
export function parseRadioBrowserStation(raw: unknown): RadioDirectoryStation | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const normalized = normalizeRadioStation({
    name: cleanText(row.name, 200),
    streamUrl: cleanText(row.url_resolved, 2000) || cleanText(row.url, 2000),
    homepage: cleanText(row.homepage, 2000),
    favicon: cleanText(row.favicon, 2000),
    country: cleanText(row.country, 100),
    language: cleanText(row.language, 100),
    tags: cleanText(row.tags, 500),
    codec: cleanText(row.codec, 32),
    bitrate: Number(row.bitrate) || 0,
    source: 'radio-browser',
    externalId: cleanText(row.stationuuid, 64),
  });
  if (!normalized) return null;
  return {
    ...(normalized as Required<RadioStationInput>),
    source: 'radio-browser',
    votes: Math.max(0, Number(row.votes) || 0),
    clickCount: Math.max(0, Number(row.clickcount) || 0),
    lastCheckOk: row.lastcheckok === 1 || row.lastcheckok === true,
  };
}

export interface RadioSearchFilters {
  name?: string | undefined;
  country?: string | undefined;
  tag?: string | undefined;
  language?: string | undefined;
  limit?: number | undefined;
}

/** Radio Browser advanced-search query (hidebroken + click order). */
export function radioBrowserSearchParams(filters: RadioSearchFilters): URLSearchParams {
  const params = new URLSearchParams({
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
    limit: String(Math.min(Math.max(filters.limit ?? 40, 1), 100)),
  });
  if (filters.name?.trim()) params.set('name', filters.name.trim());
  if (filters.country?.trim()) params.set('country', filters.country.trim());
  if (filters.tag?.trim()) params.set('tag', filters.tag.trim());
  if (filters.language?.trim()) params.set('language', filters.language.trim());
  return params;
}

/** Dedupe directory results by stream URL, keeping the most-clicked. */
export function dedupeRadioStations(stations: RadioDirectoryStation[]): RadioDirectoryStation[] {
  const byUrl = new Map<string, RadioDirectoryStation>();
  for (const station of stations) {
    const existing = byUrl.get(station.streamUrl);
    if (!existing || station.clickCount > existing.clickCount) {
      byUrl.set(station.streamUrl, station);
    }
  }
  return [...byUrl.values()].sort((a, b) => b.clickCount - a.clickCount);
}

/** First stream URL out of a PLS or M3U playlist body. */
export function streamUrlFromPlaylist(body: string): string | null {
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim();
    const pls = /^File\d+\s*=\s*(\S+)$/i.exec(trimmed);
    if (pls) {
      const url = normalizeRadioUrl(pls[1] as string);
      if (url) return url;
    }
    if (trimmed && !trimmed.startsWith('#') && !trimmed.includes('=')) {
      const url = normalizeRadioUrl(trimmed);
      if (url) return url;
    }
  }
  return null;
}

/**
 * Parse ICY metadata from a stream prefix: audio bytes up to `metaint`,
 * then one length byte (×16) and a `StreamTitle='…';` block. Returns the
 * title, or null when the prefix carries no (complete) metadata block.
 */
export function parseIcyStreamTitle(prefix: Uint8Array, metaint: number): string | null {
  if (!Number.isFinite(metaint) || metaint <= 0 || prefix.length <= metaint) return null;
  const length = (prefix[metaint] as number) * 16;
  if (length === 0 || prefix.length < metaint + 1 + length) return null;
  const block = new TextDecoder('utf-8', { fatal: false }).decode(
    prefix.subarray(metaint + 1, metaint + 1 + length),
  );
  const match = /StreamTitle='([^']*)'/.exec(block);
  const title = match?.[1]?.trim();
  return title ? title.slice(0, 300) : null;
}

/** Split an ICY "Artist - Title" string when it has that shape. */
export function splitIcyTitle(title: string): { artist: string; title: string } {
  const index = title.indexOf(' - ');
  if (index <= 0) return { artist: '', title };
  return { artist: title.slice(0, index).trim(), title: title.slice(index + 3).trim() };
}

export interface SavedRadioStation {
  id: number;
  favourite: boolean;
  lastPlayedAt: Date | string | null;
  playCount: number;
  name: string;
}

/** Favourites first, then most recently played, then name. */
export function sortSavedStations<T extends SavedRadioStation>(stations: T[]): T[] {
  return [...stations].sort((a, b) => {
    if (a.favourite !== b.favourite) return a.favourite ? -1 : 1;
    const aTime = a.lastPlayedAt ? new Date(a.lastPlayedAt).getTime() : 0;
    const bTime = b.lastPlayedAt ? new Date(b.lastPlayedAt).getTime() : 0;
    if (aTime !== bTime) return bTime - aTime;
    return a.name.localeCompare(b.name);
  });
}
