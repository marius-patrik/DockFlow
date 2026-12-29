/**
 * Video slice 25 (parity §28): privacy & safety engine. Pure — the
 * panel, the server procedures (auto-MCP) and the tests all read the
 * same redaction, fetch-policy and rating rules from here.
 */

const SENSITIVE_QUERY_KEYS = new Set([
  'token',
  'access_token',
  'key',
  'api_key',
  'apikey',
  'password',
  'passwd',
  'auth',
  'authorization',
  'signature',
  'sig',
  'secret',
  'session',
  'cookie',
]);

const MASK = '•••';

/** True when the URL carries userinfo password or a sensitive query value. */
export function streamUrlHasCredentials(input: string): boolean {
  const url = parseUrl(input);
  if (!url) return /\/\/[^/@\s]+:[^/@\s]+@/.test(input);
  if (url.password) return true;
  for (const key of url.searchParams.keys()) {
    if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) return true;
  }
  return false;
}

function parseUrl(input: string): URL | null {
  try {
    return new URL(input.trim());
  } catch {
    return null;
  }
}

/**
 * Mask credentials in a stream URL for display, history and logs:
 * userinfo password and sensitive query values become `•••`. The
 * username stays (it identifies the account, it is not a secret);
 * scheme/host/path stay so the entry remains recognisable. Junk
 * input gets credential-shaped substrings masked in place.
 */
export function redactStreamUrl(input: string): string {
  const trimmed = input.trim();
  const url = parseUrl(trimmed);
  if (!url) return redactText(trimmed);
  if (url.password) url.password = MASK;
  for (const key of [...url.searchParams.keys()]) {
    if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) url.searchParams.set(key, MASK);
  }
  return url.toString();
}

/** Mask credential-shaped substrings inside free text (log lines, errors). */
export function redactText(text: string): string {
  return text
    .replace(/(\/\/[^/@\s:]+):[^/@\s]+@/g, `$1:${MASK}@`)
    .replace(
      /([?&](?:token|access_token|key|api_key|apikey|password|passwd|auth|authorization|signature|sig|secret|session|cookie)=)[^&\s]+/gi,
      `$1${MASK}`,
    );
}

export type MetadataFetchKind = 'poster' | 'subtitle' | 'cddb' | 'metadata' | 'local' | 'embedded';

/**
 * Network metadata fetching (posters, subtitle providers, CDDB-class
 * lookups) is opt-in via `video.networkMetadataFetch`; local files
 * and embedded metadata never need consent.
 */
export function metadataFetchAllowed(kind: MetadataFetchKind, optIn: boolean): boolean {
  if (kind === 'local' || kind === 'embedded') return true;
  return optIn === true;
}

export const VIDEO_RATINGS = ['g', 'pg', 'pg13', 'r', 'nc17'] as const;
export type VideoRating = (typeof VIDEO_RATINGS)[number];
export type ParentalRatingCap = 'off' | 'g' | 'pg' | 'pg13' | 'r';

/** Normalise free-form rating text (PG-13, TV-MA, 18, …) to the ladder. */
export function normaliseRating(input: string | null | undefined): VideoRating | null {
  if (!input) return null;
  const value = input
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  if (value === 'g' || value === 'u' || value === '0' || value === 'tv y' || value === 'tvy') {
    return 'g';
  }
  if (value === 'pg' || value === 'tvpg' || value === '7' || value === '12a') return 'pg';
  if (value === 'pg13' || value === 'tv14' || value === '12' || value === '13') return 'pg13';
  if (value === 'r' || value === 'tvma' || value === '15' || value === '16' || value === '18') {
    return 'r';
  }
  if (value === 'nc17' || value === 'x' || value === 'adult') return 'nc17';
  return null;
}

/**
 * Parental lock verdict: an item rated above the cap is locked until
 * the PIN is verified for the session. Unrated items and cap `off`
 * never lock (the cap is a ceiling on known ratings, not a whitelist).
 */
export function ratingLocked(
  itemRating: string | null | undefined,
  cap: ParentalRatingCap,
  pinVerified: boolean,
): boolean {
  if (cap === 'off' || pinVerified) return false;
  const rating = normaliseRating(itemRating);
  if (!rating) return false;
  return VIDEO_RATINGS.indexOf(rating) > VIDEO_RATINGS.indexOf(cap);
}

export interface VideoPrivacyEntry {
  /** Parity §28 line this entry covers. */
  surface: string;
  mechanism: string;
  enforcedAt: string;
}

export const VIDEO_PRIVACY_CATALOGUE: VideoPrivacyEntry[] = [
  {
    surface: 'Metadata/network fetching opt-in',
    mechanism:
      'video.networkMetadataFetch defaults off; poster/subtitle/CDDB provider fetching is refused with an explanation until enabled. Local/embedded metadata always works.',
    enforcedAt: 'VideoPrivacySection toggle + subtitle provider gate (metadataFetchAllowed)',
  },
  {
    surface: 'No telemetry; watch history account-only, clearable',
    mechanism:
      'No analytics calls anywhere in the video surface. Watch state lives in per-account library rows + local recents; Clear watch history zeroes position/play-count/watched and recents clear in the Open section.',
    enforcedAt: 'video.clearWatchHistory + recent-media clear',
  },
  {
    surface: 'Stream URL credentials never logged/shown raw',
    mechanism:
      'redactStreamUrl masks userinfo passwords and sensitive query values; recents persist and display only the redacted form.',
    enforcedAt: 'packages/client/src/lib/video-privacy.ts, recordRecent, video.redactStreamUrl',
  },
  {
    surface: 'SSRF guard on server stream fetching',
    mechanism:
      'assertUpstreamUrlAllowed blocks metadata/link-local/loopback always and private ranges unless the caller is host-gated; redirects re-checked.',
    enforcedAt: 'packages/server/src/upstream-url.ts via video-network/video-streaming',
  },
  {
    surface: 'Host-access gating',
    mechanism:
      'Local files, recording, convert output, stream-out and DLNA serve run behind hostProcedure; accounts without host access get a plain refusal.',
    enforcedAt: 'packages/server/src/procedure.ts hostProcedure across video-* routers',
  },
  {
    surface: 'Per-account isolation',
    mechanism:
      'Library, history, playlists, bookmarks and jobs are keyed by userId in every query; parental PIN file is per account.',
    enforcedAt: 'video_library_items/video_playlists/video_bookmarks userId filters',
  },
  {
    surface: 'Content ratings / parental lock PIN',
    mechanism:
      'video.parentalRatingCap ceiling over the g<pg<pg13<r<nc17 ladder; PIN stored only as salted SHA-256 per account, verified server-side.',
    enforcedAt: 'ratingLocked + video.parentalPin* procedures',
  },
  {
    surface: 'Malformed media cannot crash the pipeline',
    mechanism:
      'ffmpeg/ffprobe run as capped subprocesses (timeout kill, bounded output, per-job isolation); a garbage file fails its probe cleanly and the session stays up.',
    enforcedAt: 'packages/server/src/video.ts run() caps + video-smoke malformed fixture',
  },
];
