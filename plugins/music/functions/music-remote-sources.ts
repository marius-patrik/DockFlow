/**
 * Free & legal remote sources pure logic (music slice 33,
 * .agents/notes/plans/music-remote-sources.md): the source-plugin registry,
 * Internet Archive / Jamendo / Audius response parsers, licence and
 * download-eligibility decisions, and unified-search ranking.
 * No I/O here — the server fetches, the panel renders.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ccLicenceBadge } from './music-privacy';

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

export const ARCHIVE_COLLECTIONS = [
  { id: 'audio', name: 'All audio' },
  { id: 'opensource_audio', name: 'Community audio' },
  { id: 'etree', name: 'Live Music Archive' },
  { id: 'netlabels', name: 'Netlabels (CC)' },
  { id: 'audio_music', name: 'Music, Arts & Culture' },
  { id: 'georgeblood', name: '78 RPMs (public domain)' },
] as const;

export const ARCHIVE_AUDIO_EXT = /\.(mp3|flac|ogg|opus|m4a|wav|aiff?)$/i;
