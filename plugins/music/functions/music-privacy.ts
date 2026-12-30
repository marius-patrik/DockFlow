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

export type MusicUploadVerdict = { ok: true; format: string } | { ok: false; reason: string };

export type ExplicitLabel = 'explicit' | 'clean' | null;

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
