/**
 * Music slice 26: privacy, safety & legal pure engine
 * (.agents/requirements/music-privacy.md). No I/O: upload validation,
 * client-manifest path guard, explicit labelling, remote-source
 * licence catalogue, token-bucket rate limiting and the
 * data-export shape. Server and panel share this exactly.
 */

export const MUSIC_UPLOAD_MAX_BYTES = 200 * 1024 * 1024;

export const MUSIC_UPLOAD_FORMATS: Record<string, string> = {
  '.mp3': 'mp3',
  '.m4a': 'm4a',
  '.m4b': 'm4a',
  '.aac': 'aac',
  '.flac': 'flac',
  '.ogg': 'ogg',
  '.oga': 'ogg',
  '.opus': 'ogg',
  '.wav': 'wav',
  '.wave': 'wav',
  '.webm': 'webm',
  '.mka': 'webm',
  '.aiff': 'aiff',
  '.aif': 'aiff',
  '.wma': 'wma',
  '.dsf': 'dsf',
  '.dff': 'dff',
  '.ape': 'ape',
  '.tta': 'tta',
  '.wv': 'wavpack',
  '.mid': 'midi',
  '.midi': 'midi',
};

export const DANGEROUS_EXTENSIONS = new Set([
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.sh',
  '.bash',
  '.zsh',
  '.bat',
  '.cmd',
  '.ps1',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.py',
  '.rb',
  '.pl',
  '.php',
  '.jar',
  '.apk',
  '.msi',
  '.dmg',
  '.pkg',
  '.deb',
  '.rpm',
  '.zip',
  '.tar',
  '.gz',
  '.7z',
  '.rar',
  '.html',
  '.htm',
  '.svg',
  '.scr',
  '.com',
  '.vbs',
  '.wsf',
]);

function ascii(bytes: ArrayLike<number>, start: number, length: number): string {
  let out = '';
  for (let i = start; i < start + length && i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i] ?? 0);
  }
  return out;
}

/** Sniff the container family from magic bytes; null when unknown. */
export function sniffMusicFormat(header: ArrayLike<number>): string | null {
  if (header.length < 4) return null;
  if (ascii(header, 0, 3) === 'ID3') return 'mp3';
  // MPEG audio frame sync (11 bits) with a plausible layer.
  if (header[0] === 0xff && ((header[1] ?? 0) & 0xe0) === 0xe0) {
    const layer = ((header[1] ?? 0) >> 1) & 0x3;
    return layer === 0 ? 'aac' : 'mp3';
  }
  if (ascii(header, 0, 4) === 'fLaC') return 'flac';
  if (ascii(header, 0, 4) === 'OggS') return 'ogg';
  if (ascii(header, 0, 4) === 'RIFF' && ascii(header, 8, 4) === 'WAVE') return 'wav';
  if (ascii(header, 4, 4) === 'ftyp') return 'm4a';
  if (ascii(header, 0, 4) === 'FORM' && ['AIFF', 'AIFC'].includes(ascii(header, 8, 4)))
    return 'aiff';
  if (ascii(header, 0, 4) === 'ADIF') return 'aac';
  if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3)
    return 'webm';
  // ASF/WMA header GUID 30 26 B2 75 8E 66 CF 11 A6 D9 00 AA 00 62 CE 6C
  const asf = [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11];
  if (asf.every((byte, i) => header[i] === byte)) return 'wma';
  if (ascii(header, 0, 4) === 'DSD ') return 'dsf';
  if (ascii(header, 0, 4) === 'FRM8') return 'dff';
  if (ascii(header, 0, 4) === 'MAC ') return 'ape';
  if (ascii(header, 0, 4) === 'TTA1') return 'tta';
  if (ascii(header, 0, 4) === 'wvpk') return 'wavpack';
  if (ascii(header, 0, 4) === 'MThd') return 'midi';
  return null;
}

export type MusicUploadVerdict = { ok: true; format: string } | { ok: false; reason: string };

/**
 * Upload gate: extension allowlist + decoded-size cap + magic-byte
 * agreement. Anything executable-shaped is refused before staging;
 * accepted files are only probed/decoded, never executed.
 */
export function validateMusicUpload(input: {
  filename: string;
  sizeBytes: number;
  header: ArrayLike<number>;
}): MusicUploadVerdict {
  const name = input.filename.split(/[\\/]/).pop() ?? '';
  const parts = name.toLowerCase().split('.');
  const ext = parts.length > 1 ? `.${parts[parts.length - 1]}` : '';
  if (!name || !ext) return { ok: false, reason: 'File has no extension' };
  // Double extensions hide the real type either way round.
  for (const part of parts.slice(1, -1)) {
    if (DANGEROUS_EXTENSIONS.has(`.${part}`) || MUSIC_UPLOAD_FORMATS[`.${part}`]) {
      return { ok: false, reason: `Double extension refused: ${name}` };
    }
  }
  if (DANGEROUS_EXTENSIONS.has(ext)) {
    return { ok: false, reason: `Executable or archive files are not accepted: ${ext}` };
  }
  const format = MUSIC_UPLOAD_FORMATS[ext];
  if (!format) return { ok: false, reason: `Unsupported audio extension: ${ext}` };
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { ok: false, reason: 'File is empty' };
  }
  if (input.sizeBytes > MUSIC_UPLOAD_MAX_BYTES) {
    return {
      ok: false,
      reason: `File is larger than ${Math.round(MUSIC_UPLOAD_MAX_BYTES / 1024 / 1024)} MB`,
    };
  }
  const sniffed = sniffMusicFormat(input.header);
  if (!sniffed) {
    return { ok: false, reason: 'File contents are not recognised audio' };
  }
  // ADTS AAC and MP3 share frame sync; m4a/mp4 containers sniff as m4a.
  const compatible =
    sniffed === format ||
    (format === 'aac' && sniffed === 'mp3') ||
    (format === 'mp3' && sniffed === 'aac');
  if (!compatible) {
    return {
      ok: false,
      reason: `Extension ${ext} does not match contents (${sniffed})`,
    };
  }
  return { ok: true, format };
}

/**
 * Client-device manifest paths: the server only ever sees a
 * relative path. Absolute POSIX/Windows/UNC paths, drive letters,
 * `..` segments and NUL are refused; backslashes normalise to `/`.
 */
export function validateClientRelPath(
  value: string,
): { ok: true; path: string } | { ok: false; reason: string } {
  if (value.includes('\0')) return { ok: false, reason: 'Path contains NUL' };
  const normalised = value.replace(/\\/g, '/').trim();
  if (!normalised) return { ok: false, reason: 'Path is empty' };
  if (normalised.startsWith('/')) {
    return { ok: false, reason: 'Absolute paths never leave the device' };
  }
  if (/^[a-zA-Z]:/.test(normalised)) {
    return { ok: false, reason: 'Drive paths never leave the device' };
  }
  const segments = normalised.split('/').filter((segment) => segment !== '' && segment !== '.');
  if (segments.some((segment) => segment === '..')) {
    return { ok: false, reason: 'Path traversal refused' };
  }
  if (!segments.length) return { ok: false, reason: 'Path is empty' };
  return { ok: true, path: segments.join('/') };
}

export type ExplicitLabel = 'explicit' | 'clean' | null;

/** Provider metadata wins; title/album markers are the fallback. */
export function explicitLabel(input: {
  title?: string | undefined;
  album?: string | undefined;
  providerExplicitness?: string | null | undefined;
}): ExplicitLabel {
  const provider = (input.providerExplicitness ?? '').toLowerCase();
  if (provider === 'explicit') return 'explicit';
  if (provider === 'cleaned' || provider === 'clean') return 'clean';
  const haystack = `${input.title ?? ''} ${input.album ?? ''}`;
  if (/[([]\s*explicit\s*[)\]]/i.test(haystack) || /\bexplicit version\b/i.test(haystack)) {
    return 'explicit';
  }
  if (/[([]\s*clean\s*[)\]]/i.test(haystack) || /\bclean version\b/i.test(haystack)) {
    return 'clean';
  }
  return null;
}

export interface RemoteSourceLicence {
  id: string;
  name: string;
  licence: string;
  attribution: string;
  shownToUser: string;
}

/** Every remote source Music talks to, with licence + attribution. */
export const REMOTE_SOURCE_LICENCES: RemoteSourceLicence[] = [
  {
    id: 'musicbrainz',
    name: 'MusicBrainz',
    licence: 'CC0 (core data) / CC BY-NC-SA (supplementary data)',
    attribution: 'Metadata from MusicBrainz',
    shownToUser: 'Provider badge on catalogue results',
  },
  {
    id: 'coverartarchive',
    name: 'Cover Art Archive',
    licence: 'Per-release; most artwork is copyrighted by its owners',
    attribution: 'Artwork via Cover Art Archive / Internet Archive',
    shownToUser: 'Artwork source in track details',
  },
  {
    id: 'deezer',
    name: 'Deezer',
    licence: 'Deezer API terms; 30-second previews only',
    attribution: 'Preview provided by Deezer',
    shownToUser: 'Provider badge on catalogue results',
  },
  {
    id: 'itunes',
    name: 'Apple iTunes Search',
    licence: 'Apple iTunes Search API terms; previews only',
    attribution: 'Preview provided by Apple',
    shownToUser: 'Provider badge on catalogue results',
  },
  {
    id: 'lrclib',
    name: 'LRCLIB',
    licence: 'Community-contributed lyrics; rights stay with songwriters',
    attribution: 'Lyrics from LRCLIB',
    shownToUser: 'Lyrics source line under the lyrics',
  },
  {
    id: 'radio-browser',
    name: 'Radio Browser',
    licence: 'Community directory (public domain data); streams belong to stations',
    attribution: 'Station directory by Radio Browser',
    shownToUser: 'Directory credit in Radio view',
  },
  {
    id: 'podcast-feeds',
    name: 'Podcast feeds',
    licence: 'Per-publisher; episodes stream from the publisher',
    attribution: 'Publisher named on every episode',
    shownToUser: 'Feed author/publisher on podcast pages',
  },
  {
    id: 'cc-catalogues',
    name: 'Creative Commons catalogues',
    licence: 'Per-track CC licence declared by the source',
    attribution: 'Creator + licence shown before download',
    shownToUser: 'Licence badge + attribution line on CC results',
  },
];

/** Parse a CC licence URL/name into a short badge + deed link. */
export function ccLicenceBadge(
  value: string | null | undefined,
): { badge: string; url: string } | null {
  if (!value) return null;
  const match = value.match(
    /creativecommons\.org\/licenses\/(by(?:-nc)?(?:-nd|-sa)?|zero)\/([\d.]+)/i,
  );
  if (match) {
    return {
      badge: `CC ${match[1]?.toUpperCase()} ${match[2]}`,
      url: `https://creativecommons.org/licenses/${match[1]?.toLowerCase()}/${match[2]}/`,
    };
  }
  const named = value.match(/\bCC\s?(BY(?:-NC)?(?:-ND|-SA)?|0)\s?([\d.]+)?/i);
  if (named) {
    const kind = named[1]?.toLowerCase() === '0' ? 'zero' : named[1]?.toLowerCase();
    const version = named[2] ?? '4.0';
    return {
      badge: `CC ${named[1]?.toUpperCase()} ${version}`,
      url:
        kind === 'zero'
          ? 'https://creativecommons.org/publicdomain/zero/1.0/'
          : `https://creativecommons.org/licenses/${kind}/${version}/`,
    };
  }
  return null;
}

export interface RateLimitBudget {
  /** Sustained requests per minute. */
  perMinute: number;
  /** Burst allowance. */
  burst: number;
  /** Response cache TTL in ms. */
  cacheTtlMs: number;
}

export const MUSIC_RATE_LIMITS: Record<string, RateLimitBudget> = {
  musicbrainz: { perMinute: 50, burst: 5, cacheTtlMs: 10 * 60_000 },
  deezer: { perMinute: 50, burst: 10, cacheTtlMs: 5 * 60_000 },
  itunes: { perMinute: 20, burst: 5, cacheTtlMs: 5 * 60_000 },
  lrclib: { perMinute: 60, burst: 10, cacheTtlMs: 30 * 60_000 },
  discogs: { perMinute: 60, burst: 10, cacheTtlMs: 10 * 60_000 },
  default: { perMinute: 60, burst: 10, cacheTtlMs: 5 * 60_000 },
};

/** Pure token bucket with injected clock. */
export class TokenBucket {
  private tokens: number;
  private updatedAt: number;
  private blockedUntil = 0;

  constructor(
    private budget: RateLimitBudget,
    now = 0,
  ) {
    this.tokens = budget.burst;
    this.updatedAt = now;
  }

  private refill(now: number): void {
    const elapsed = Math.max(0, now - this.updatedAt);
    this.tokens = Math.min(
      this.budget.burst,
      this.tokens + (elapsed / 60_000) * this.budget.perMinute,
    );
    this.updatedAt = now;
  }

  /** Consume one token; returns retry-after ms when refused (0 = ok). */
  tryConsume(now: number): number {
    this.refill(now);
    if (now < this.blockedUntil) return this.blockedUntil - now;
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return 0;
    }
    const deficit = 1 - this.tokens;
    return Math.ceil((deficit / this.budget.perMinute) * 60_000);
  }

  /** Honour a provider 429 / Retry-After: block until now + ms. */
  backOff(now: number, ms: number): void {
    this.blockedUntil = Math.max(this.blockedUntil, now + Math.max(0, ms));
    this.tokens = 0;
    this.updatedAt = now;
  }

  state(now: number): { tokens: number; blockedForMs: number } {
    this.refill(now);
    return {
      tokens: Math.floor(this.tokens),
      blockedForMs: Math.max(0, this.blockedUntil - now),
    };
  }
}

export interface MusicDataExport {
  format: 'dockflow-music-export';
  version: 1;
  exportedAt: string;
  counts: Record<string, number>;
  tracks: unknown[];
  favourites: unknown[];
  playlists: unknown[];
  queue: unknown;
  history: unknown[];
  stations: unknown[];
  podcasts: unknown[];
  podcastEpisodes: unknown[];
  podcastBookmarks: unknown[];
  acquisitions: unknown[];
  socialProfile: unknown;
  shares: unknown[];
}

/**
 * Assemble the per-account export. Server file locations are
 * stripped from tracks; nothing from other accounts is present
 * because every input row is already account-scoped by the caller.
 */
export function buildMusicDataExport(input: {
  exportedAt: string;
  tracks: Record<string, unknown>[];
  playlists: unknown[];
  queue: unknown;
  history: unknown[];
  stations: unknown[];
  podcasts: unknown[];
  podcastEpisodes: unknown[];
  podcastBookmarks: unknown[];
  acquisitions: unknown[];
  socialProfile: unknown;
  shares: unknown[];
}): MusicDataExport {
  const tracks = input.tracks.map((track) => {
    const { location: _location, userId: _userId, ...rest } = track;
    return rest;
  });
  const favourites = tracks.filter(
    (track) => (track as { favourite?: unknown }).favourite === true,
  );
  return {
    format: 'dockflow-music-export',
    version: 1,
    exportedAt: input.exportedAt,
    counts: {
      tracks: tracks.length,
      favourites: favourites.length,
      playlists: input.playlists.length,
      history: input.history.length,
      stations: input.stations.length,
      podcasts: input.podcasts.length,
      podcastEpisodes: input.podcastEpisodes.length,
      podcastBookmarks: input.podcastBookmarks.length,
      acquisitions: input.acquisitions.length,
      shares: input.shares.length,
    },
    tracks,
    favourites,
    playlists: input.playlists,
    queue: input.queue,
    history: input.history,
    stations: input.stations,
    podcasts: input.podcasts,
    podcastEpisodes: input.podcastEpisodes,
    podcastBookmarks: input.podcastBookmarks,
    acquisitions: input.acquisitions,
    socialProfile: input.socialProfile,
    shares: input.shares,
  };
}

/** FK-safe deletion order for delete-my-music-data. */
export const MUSIC_DELETION_TABLES = [
  'musicShareComments',
  'musicShareLikes',
  'musicShares',
  'musicFollows',
  'musicBlocks',
  'musicReports',
  'musicSocialProfiles',
  'musicPodcastBookmarks',
  'musicPodcastEpisodes',
  'musicPodcasts',
  'musicStations',
  'musicHistory',
  'musicAcquisitions',
  'musicQueue',
  'musicPlaylists',
  'musicTracks',
] as const;
