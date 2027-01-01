/**
 * Free & legal remote sources pure logic (music slice 33,
 * .agents/requirements/music-remote-sources.md): the source-plugin registry,
 * Internet Archive / Jamendo / Audius response parsers, licence and
 * download-eligibility decisions, and unified-search ranking.
 * No I/O here — the server fetches, the panel renders.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { NATIVE_AUDIO_PATTERN } from '@dockflow/lib/music-formats';
import { ccLicenceBadge } from '@dockflow/plugin-music/functions/music-privacy';

export type RemoteSourceId =
  'internet-archive' | 'jamendo' | 'audius' | 'bandcamp' | 'soundcloud' | 'free-music-archive';

export interface RemoteSourceDescriptor {
  id: RemoteSourceId;
  name: string;
  kind: 'catalogue' | 'link-out';
  capabilities: Array<'search' | 'browse' | 'stream' | 'download' | 'link-out'>;
  licenceModel: string;
  attribution: string;
  /** Env var that must exist server-side before the source can run. */
  requiresEnv: string | null;
  homepage: string;
  /** Search link-out template (`{query}`) for link-out sources. */
  searchUrlTemplate: string | null;
}

/**
 * The source-plugin registry. A new legal free source is one entry
 * here plus one parser in this file plus one fetcher server-side;
 * search, browse, licence display and download stay source-agnostic.
 */
export const REMOTE_SOURCES: RemoteSourceDescriptor[] = [
  {
    id: 'internet-archive',
    name: 'Internet Archive',
    kind: 'catalogue',
    capabilities: ['search', 'browse', 'stream', 'download'],
    licenceModel: 'Per-item licence declared by the uploader (often CC / public domain)',
    attribution: 'Audio via Internet Archive; creator + licence shown per item',
    requiresEnv: null,
    homepage: 'https://archive.org/details/audio',
    searchUrlTemplate: null,
  },
  {
    id: 'jamendo',
    name: 'Jamendo',
    kind: 'catalogue',
    capabilities: ['search', 'browse', 'stream', 'download'],
    licenceModel: 'Creative Commons per track; download only where the artist allows it',
    attribution: 'Music from Jamendo under the track’s Creative Commons licence',
    requiresEnv: 'JAMENDO_CLIENT_ID',
    homepage: 'https://www.jamendo.com',
    searchUrlTemplate: null,
  },
  {
    id: 'audius',
    name: 'Audius',
    kind: 'catalogue',
    capabilities: ['search', 'browse', 'stream', 'download'],
    licenceModel: 'Per-track rights declared by the artist; download only when marked',
    attribution: 'Streamed from Audius; artist credited per track',
    requiresEnv: null,
    homepage: 'https://audius.co',
    searchUrlTemplate: null,
  },
  {
    id: 'bandcamp',
    name: 'Bandcamp',
    kind: 'link-out',
    capabilities: ['link-out'],
    licenceModel: 'Artist-set; purchases are yours to import as files',
    attribution: 'Bandcamp artist pages open on bandcamp.com',
    requiresEnv: null,
    homepage: 'https://bandcamp.com',
    searchUrlTemplate: 'https://bandcamp.com/search?q={query}',
  },
  {
    id: 'soundcloud',
    name: 'SoundCloud',
    kind: 'link-out',
    capabilities: ['link-out'],
    licenceModel: 'Per-track; public streams stay on soundcloud.com under its terms',
    attribution: 'SoundCloud pages open on soundcloud.com',
    requiresEnv: null,
    homepage: 'https://soundcloud.com',
    searchUrlTemplate: 'https://soundcloud.com/search?q={query}',
  },
  {
    id: 'free-music-archive',
    name: 'Free Music Archive',
    kind: 'link-out',
    capabilities: ['link-out'],
    licenceModel: 'Creative Commons per track, declared on the track page',
    attribution: 'Free Music Archive pages open on freemusicarchive.org',
    requiresEnv: null,
    homepage: 'https://freemusicarchive.org',
    searchUrlTemplate: 'https://freemusicarchive.org/search?query={query}',
  },
];

export function remoteSource(id: string): RemoteSourceDescriptor | null {
  return REMOTE_SOURCES.find((source) => source.id === id) ?? null;
}

export interface RemoteTrack {
  source: RemoteSourceId;
  externalId: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number | null;
  artworkUrl: string | null;
  streamUrl: string | null;
  pageUrl: string;
  /** Raw licence string/URL from the source, '' when not stated. */
  licence: string;
  licenceBadge: string | null;
  licenceUrl: string | null;
  downloadable: boolean;
  attribution: string;
  /** Item-level result that must expand to files before playing. */
  needsResolve: boolean;
}

function text(value: unknown, max = 300): string {
  if (typeof value === 'string') return value.trim().slice(0, max);
  if (Array.isArray(value)) return text(value[0], max);
  if (typeof value === 'number') return String(value);
  return '';
}

function httpsUrl(value: unknown): string | null {
  const raw = text(value, 2000);
  if (!raw) return null;
  try {
    const url = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return url.href;
  } catch (error) {
    ignoreCaughtError(
      'clean remote source url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}

function duration(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** Licence badge + deed link: CC parser first, public domain next. */
export function licenceDisplay(licence: string): { badge: string | null; url: string | null } {
  const cc = ccLicenceBadge(licence);
  if (cc) return cc;
  if (/publicdomain|public domain|no known copyright/i.test(licence)) {
    return { badge: 'Public domain', url: 'https://creativecommons.org/publicdomain/mark/1.0/' };
  }
  return { badge: null, url: httpsUrl(licence) };
}

/**
 * Download is allowed only on the source's own say-so: an explicit
 * downloadable flag, or a CC/public-domain licence on a direct file.
 * "Licence not stated" is never downloadable.
 */
export function downloadEligibility(track: {
  licence: string;
  downloadable: boolean;
  streamUrl: string | null;
}): { allowed: boolean; reason: string } {
  if (!track.streamUrl) return { allowed: false, reason: 'No direct file to download' };
  if (track.downloadable) return { allowed: true, reason: 'Source marks this track downloadable' };
  const { badge } = licenceDisplay(track.licence);
  if (badge) return { allowed: true, reason: `Licensed ${badge}` };
  return { allowed: false, reason: 'Licence does not clearly permit download' };
}

function finishTrack(
  partial: Omit<RemoteTrack, 'licenceBadge' | 'licenceUrl' | 'attribution'>,
): RemoteTrack {
  const display = licenceDisplay(partial.licence);
  const source = remoteSource(partial.source);
  return {
    ...partial,
    licenceBadge: display.badge,
    licenceUrl: display.url,
    attribution: partial.artist
      ? `${partial.artist} via ${source?.name ?? partial.source}`
      : (source?.attribution ?? ''),
  };
}

/* ---------------- Internet Archive ---------------- */

export const ARCHIVE_COLLECTIONS = [
  { id: 'audio', name: 'All audio' },
  { id: 'opensource_audio', name: 'Community audio' },
  { id: 'etree', name: 'Live Music Archive' },
  { id: 'netlabels', name: 'Netlabels (CC)' },
  { id: 'audio_music', name: 'Music, Arts & Culture' },
  { id: 'georgeblood', name: '78 RPMs (public domain)' },
] as const;

export function archiveSearchParams(input: {
  query: string;
  collection?: string | undefined;
  limit: number;
  browse?: boolean | undefined;
}): URLSearchParams {
  const terms = ['mediatype:(audio)'];
  if (input.collection && input.collection !== 'audio') {
    terms.push(`collection:(${input.collection})`);
  }
  const q = input.query.trim();
  if (q) terms.push(`(${q.replace(/[()"]/g, ' ')})`);
  const params = new URLSearchParams({
    q: terms.join(' AND '),
    rows: String(Math.max(1, Math.min(input.limit, 50))),
    page: '1',
    output: 'json',
  });
  for (const field of [
    'identifier',
    'title',
    'creator',
    'date',
    'downloads',
    'licenseurl',
    'collection',
  ]) {
    params.append('fl[]', field);
  }
  // Relevance is Archive's default; explicit 'score' sort is rejected.
  if (input.browse || !q) params.append('sort[]', 'downloads desc');
  return params;
}

export function parseArchiveSearch(payload: unknown): RemoteTrack[] {
  const docs =
    payload && typeof payload === 'object'
      ? ((payload as { response?: { docs?: unknown } }).response?.docs ?? [])
      : [];
  if (!Array.isArray(docs)) return [];
  const out: RemoteTrack[] = [];
  for (const doc of docs) {
    if (!doc || typeof doc !== 'object') continue;
    const row = doc as Record<string, unknown>;
    const identifier = text(row.identifier, 200);
    if (!identifier || !/^[\w.-]+$/.test(identifier)) continue;
    out.push(
      finishTrack({
        source: 'internet-archive',
        externalId: identifier,
        title: text(row.title) || identifier,
        artist: text(row.creator),
        album: '',
        durationSec: null,
        artworkUrl: `https://archive.org/services/img/${identifier}`,
        streamUrl: null,
        pageUrl: `https://archive.org/details/${identifier}`,
        licence: text(row.licenseurl, 500),
        downloadable: false,
        needsResolve: true,
      }),
    );
  }
  return out;
}

// Browser-native formats, derived from the audio catalogue (#1730).
export const ARCHIVE_AUDIO_EXT = NATIVE_AUDIO_PATTERN;

/** Expand an Archive item's metadata into playable file-level tracks. */
export function parseArchiveItem(payload: unknown, identifier: string): RemoteTrack[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as { metadata?: Record<string, unknown>; files?: unknown };
  const meta = root.metadata ?? {};
  const licence = text(meta.licenseurl, 500);
  const itemTitle = text(meta.title) || identifier;
  const artist = text(meta.creator);
  const files = Array.isArray(root.files) ? root.files : [];
  const audio = files.filter((file): file is Record<string, unknown> => {
    if (!file || typeof file !== 'object') return false;
    const name = text((file as Record<string, unknown>).name, 500);
    // Originals and derivatives both play; samples/previews do not count.
    return ARCHIVE_AUDIO_EXT.test(name) && !/(_sample|_preview)\./i.test(name);
  });
  // Prefer the most compatible original per stem: mp3 > ogg/opus > flac.
  const rank = (name: string) =>
    /\.mp3$/i.test(name) ? 0 : /\.(ogg|opus|m4a)$/i.test(name) ? 1 : 2;
  const byStem = new Map<string, Record<string, unknown>>();
  for (const file of audio) {
    const name = text(file.name, 500);
    const stem = name.replace(ARCHIVE_AUDIO_EXT, '').toLowerCase();
    const existing = byStem.get(stem);
    if (!existing || rank(name) < rank(text(existing.name, 500))) byStem.set(stem, file);
  }
  return [...byStem.values()].slice(0, 100).map((file) => {
    const name = text(file.name, 500);
    const fileTitle = text(file.title) || name.replace(ARCHIVE_AUDIO_EXT, '').replace(/_/g, ' ');
    return finishTrack({
      source: 'internet-archive',
      externalId: `${identifier}/${name}`,
      title: audio.length > 1 ? fileTitle : itemTitle,
      artist,
      album: itemTitle,
      durationSec: duration(file.length),
      artworkUrl: `https://archive.org/services/img/${identifier}`,
      streamUrl: `https://archive.org/download/${identifier}/${name
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`,
      pageUrl: `https://archive.org/details/${identifier}`,
      licence,
      downloadable: false,
      needsResolve: false,
    });
  });
}

/* ---------------- Jamendo ---------------- */

export function jamendoSearchParams(input: {
  clientId: string;
  query: string;
  limit: number;
  browse?: boolean | undefined;
}): URLSearchParams {
  const params = new URLSearchParams({
    client_id: input.clientId,
    format: 'json',
    limit: String(Math.max(1, Math.min(input.limit, 50))),
    audioformat: 'mp32',
    include: 'licenses',
  });
  if (input.browse || !input.query.trim()) params.set('order', 'popularity_total');
  else params.set('search', input.query.trim());
  return params;
}

export function parseJamendoTracks(payload: unknown): RemoteTrack[] {
  const results =
    payload && typeof payload === 'object'
      ? ((payload as { results?: unknown }).results ?? [])
      : [];
  if (!Array.isArray(results)) return [];
  const out: RemoteTrack[] = [];
  for (const entry of results) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const id = text(row.id, 64);
    const streamUrl = httpsUrl(row.audio);
    if (!id || !streamUrl) continue;
    const licences = row.licenses as Record<string, unknown> | undefined;
    const licence = text(licences?.ccurl, 500) || text(row.license_ccurl, 500);
    out.push(
      finishTrack({
        source: 'jamendo',
        externalId: id,
        title: text(row.name) || 'Untitled',
        artist: text(row.artist_name),
        album: text(row.album_name),
        durationSec: duration(row.duration),
        artworkUrl: httpsUrl(row.album_image) ?? httpsUrl(row.image),
        streamUrl,
        pageUrl: httpsUrl(row.shareurl) ?? `https://www.jamendo.com/track/${id}`,
        licence,
        downloadable: row.audiodownload_allowed === true,
        needsResolve: false,
      }),
    );
  }
  return out;
}

/* ---------------- Audius ---------------- */

export function parseAudiusTracks(payload: unknown): RemoteTrack[] {
  const data =
    payload && typeof payload === 'object' ? ((payload as { data?: unknown }).data ?? []) : [];
  if (!Array.isArray(data)) return [];
  const out: RemoteTrack[] = [];
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const id = text(row.id, 64);
    if (!id || row.is_streamable === false) continue;
    const user = (row.user ?? {}) as Record<string, unknown>;
    const artwork = (row.artwork ?? {}) as Record<string, unknown>;
    const permalink = text(row.permalink, 500);
    out.push(
      finishTrack({
        source: 'audius',
        externalId: id,
        title: text(row.title) || 'Untitled',
        artist: text(user.name) || text(user.handle),
        album: '',
        durationSec: duration(row.duration),
        artworkUrl: httpsUrl(artwork['480x480']) ?? httpsUrl(artwork['150x150']),
        streamUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=Dockflow`,
        pageUrl: permalink ? `https://audius.co${permalink}` : 'https://audius.co',
        licence: text(row.license, 500),
        downloadable: row.downloadable === true,
        needsResolve: false,
      }),
    );
  }
  return out;
}

/* ---------------- Unified search + prefs ---------------- */

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Merge per-source results into one ranked list: exact artist/title
 * matches first, duplicates across sources collapsed to the first
 * (most downloadable) copy, source order preserved as tie-break.
 */
export function unifyRemoteResults(groups: RemoteTrack[][], query: string): RemoteTrack[] {
  const foldedQuery = fold(query);
  const seen = new Map<string, RemoteTrack>();
  for (const group of groups) {
    for (const track of group) {
      const key = `${fold(track.artist)}|${fold(track.title)}`;
      const existing = seen.get(key);
      if (!existing || (track.downloadable && !existing.downloadable)) seen.set(key, track);
    }
  }
  const score = (track: RemoteTrack) => {
    if (!foldedQuery) return 0;
    const title = fold(track.title);
    const artist = fold(track.artist);
    let value = 0;
    if (title === foldedQuery) value += 8;
    else if (title.startsWith(foldedQuery)) value += 5;
    else if (title.includes(foldedQuery)) value += 3;
    if (artist && foldedQuery.includes(artist)) value += 4;
    if (track.downloadable) value += 1;
    return value;
  };
  return [...seen.values()]
    .map((track, index) => ({ track, index, score: score(track) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.track);
}

/** Per-source enable/disable prefs; junk-tolerant, default all on. */
export function parseRemoteSourcePrefs(raw: string | null): Record<RemoteSourceId, boolean> {
  const prefs = Object.fromEntries(REMOTE_SOURCES.map((source) => [source.id, true])) as Record<
    RemoteSourceId,
    boolean
  >;
  if (!raw) return prefs;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const source of REMOTE_SOURCES) {
      if (typeof parsed[source.id] === 'boolean') prefs[source.id] = parsed[source.id] as boolean;
    }
  } catch {
    return prefs;
  }
  return prefs;
}

export function linkOutSearchUrl(sourceId: RemoteSourceId, query: string): string | null {
  const source = remoteSource(sourceId);
  if (!source?.searchUrlTemplate) return source?.homepage ?? null;
  return source.searchUrlTemplate.replace('{query}', encodeURIComponent(query.trim()));
}
