/**
 * Video slice 25 (parity §28): privacy & safety engine. Pure — the
 * panel, the server procedures (auto-MCP) and the tests all read the
 * same redaction, fetch-policy and rating rules from here.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

const SENSITIVE_QUERY_KEYS = new Set([
  'token',
  'accesstoken',
  'refreshtoken',
  'idtoken',
  'authtoken',
  'key',
  'apikey',
  'password',
  'passwd',
  'auth',
  'authorization',
  'bearer',
  'jwt',
  'signature',
  'sig',
  'secret',
  'clientsecret',
  'session',
  'sessionid',
  'cookie',
  'credential',
  'credentials',
  'privatekey',
  'otp',
  'csrf',
  'xsrf',
  'hmac',
  // Signed-URL identifiers/policy that travel with the signature
  // (legacy S3, Google storage, CloudFront): not usable alone, but
  // they identify the signing account/key, so they never show raw.
  'awsaccesskeyid',
  'googleaccessid',
  'keypairid',
  'policy',
]);

const SENSITIVE_KEY_SUFFIXES = [
  'token',
  'secret',
  'password',
  'passwd',
  'signature',
  'apikey',
  'credential',
  'credentials',
  // `secretKey`/`streamKey`/`signing_key`-class keys. Bare `key` is
  // deliberately not a suffix: `monkey`/`keyboard` stay readable.
  'secretkey',
  'accesskey',
  'signingkey',
  'streamkey',
  'playbackkey',
  'sessionkey',
  'encryptionkey',
  'keyid',
];

const MASK = '\u2022\u2022\u2022';

/**
 * Sensitive query/fragment key test. Keys are normalised by dropping
 * '-'/'_'/'.' and case, so `api-key`, `api_key`, `api.key` and `apiKey`
 * all match, and signed-URL parameters match by suffix
 * (`X-Amz-Signature`, `X-Amz-Security-Token`, `X-Goog-Signature`,
 * `auth_token`).
 */
export function isSensitiveQueryKey(key: string): boolean {
  const normalised = key.toLowerCase().replace(/[-_.]/g, '');
  if (SENSITIVE_QUERY_KEYS.has(normalised)) return true;
  return SENSITIVE_KEY_SUFFIXES.some(
    (suffix) => normalised.length >= suffix.length && normalised.endsWith(suffix),
  );
}

/**
 * Semicolon-joined parameter segments (`?a=1;token=…`): URLSearchParams
 * keeps them inside the first value, but plenty of servers split on
 * ';' too, so a sensitive segment hiding there is still a credential.
 */
function embeddedSegments(value: string): string[] {
  return value.includes(';') ? value.split(';').slice(1) : [];
}

function segmentKey(segment: string): string | null {
  const eq = segment.indexOf('=');
  return eq > 0 ? segment.slice(0, eq) : null;
}

function paramsHaveCredentials(params: URLSearchParams): boolean {
  for (const [key, value] of params.entries()) {
    if (isSensitiveQueryKey(key)) return true;
    for (const segment of embeddedSegments(value)) {
      const embedded = segmentKey(segment);
      if (embedded !== null && isSensitiveQueryKey(embedded)) return true;
    }
  }
  return false;
}

function redactValue(value: string): string {
  if (!value.includes(';')) return value;
  const [first, ...rest] = value.split(';');
  const masked = rest.map((segment) => {
    const embedded = segmentKey(segment);
    return embedded !== null && isSensitiveQueryKey(embedded) ? `${embedded}=${MASK}` : segment;
  });
  return [first, ...masked].join(';');
}

function redactParams(params: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    out.append(key, isSensitiveQueryKey(key) ? MASK : redactValue(value));
  }
  return out;
}

/** Fragment parameters (`#access_token=...`, OAuth implicit flow). */
function fragmentParams(hash: string): URLSearchParams | null {
  if (!hash || hash === '#') return null;
  const body = hash.slice(1);
  if (!body.includes('=')) return null;
  return new URLSearchParams(body);
}

/** True when the URL carries userinfo password or a sensitive query/fragment value. */
export function streamUrlHasCredentials(input: string): boolean {
  const url = parseUrl(input);
  if (!url)
    return (
      /\/\/[^/@\s]+:[^/@\s]+@/.test(input) ||
      (/[#?&;][^=\s&;]+=[^&\s;]+/.test(input) &&
        [...input.matchAll(/[#?&;]([^=\s&;]+)=/g)].some((m) => isSensitiveQueryKey(m[1] ?? '')))
    );
  if (url.password) return true;
  if (paramsHaveCredentials(url.searchParams)) return true;
  const fragment = fragmentParams(url.hash);
  return fragment !== null && paramsHaveCredentials(fragment);
}

function parseUrl(input: string): URL | null {
  try {
    return new URL(input.trim());
  } catch (error) {
    ignoreCaughtError('parse url', error, 'an unparseable URL is the invalid-input outcome');
    return null;
  }
}

/**
 * Mask credentials in a stream URL for display, history and logs:
 * userinfo password and sensitive query/fragment values become the
 * mask. The username stays (it identifies the account, it is not a
 * secret); scheme/host/path stay so the entry remains recognisable.
 * Duplicate parameters are preserved. Junk input gets
 * credential-shaped substrings masked in place.
 */
export function redactStreamUrl(input: string): string {
  const trimmed = input.trim();
  const url = parseUrl(trimmed);
  if (!url) return redactText(trimmed);
  if (url.password) url.password = MASK;
  const query = redactParams(url.searchParams).toString();
  url.search = query ? `?${query}` : '';
  const fragment = fragmentParams(url.hash);
  if (fragment) url.hash = redactParams(fragment).toString();
  return url.toString();
}

/**
 * Drop sensitive parameters (and `;key=value` segments embedded in a
 * value, which some servers also split on) from a parameter list,
 * preserving order, duplicates and every non-sensitive entry.
 * Returns true when anything was removed.
 */
function dropSensitiveParams(params: URLSearchParams): boolean {
  let dropped = false;
  const kept: Array<[string, string]> = [];
  for (const [key, value] of params.entries()) {
    if (isSensitiveQueryKey(key)) {
      dropped = true;
      continue;
    }
    if (value.includes(';')) {
      const [first, ...segments] = value.split(';');
      const safe = segments.filter((segment) => {
        const eq = segment.indexOf('=');
        const segmentKey = eq > 0 ? segment.slice(0, eq) : '';
        if (segmentKey && isSensitiveQueryKey(segmentKey)) {
          dropped = true;
          return false;
        }
        return true;
      });
      kept.push([key, [first ?? '', ...safe].join(';')]);
    } else {
      kept.push([key, value]);
    }
  }
  if (!dropped) return false;
  for (const key of [...params.keys()]) params.delete(key);
  for (const [key, value] of kept) params.append(key, value);
  return true;
}

function stripCredentialsFallback(source: string): string {
  // Scheme-less/relative source: strip any userinfo and drop
  // sensitive ?/# parameters, keeping the rest byte-identical.
  let rest = source.replace(/^(\/\/)[^/@\s]+@/, '$1');
  let changed = rest !== source;
  const hashAt = rest.indexOf('#');
  const fragment = hashAt >= 0 ? rest.slice(hashAt + 1) : '';
  if (fragment.includes('=')) {
    const params = new URLSearchParams(fragment);
    if (dropSensitiveParams(params)) {
      changed = true;
      const kept = params.toString();
      rest = rest.slice(0, hashAt) + (kept ? `#${kept}` : '');
    }
  }
  const queryAt = rest.indexOf('?');
  if (queryAt >= 0) {
    const end = rest.indexOf('#', queryAt);
    const query = rest.slice(queryAt + 1, end >= 0 ? end : undefined);
    const params = new URLSearchParams(query);
    if (dropSensitiveParams(params)) {
      changed = true;
      const kept = params.toString();
      rest = rest.slice(0, queryAt) + (kept ? `?${kept}` : '') + (end >= 0 ? rest.slice(end) : '');
    }
  }
  return changed ? rest : source;
}

/**
 * Remove credentials from a source identity entirely (userinfo plus
 * sensitive query/fragment parameters, incl. signed-URL `X-Amz-*` /
 * `X-Goog-*`), for portable interchange: playlist/library/bookmark
 * export and import. Unlike `redactStreamUrl` (display masking, the
 * entry stays recognisable), an exported file must not carry a usable
 * or masked secret, and an imported signed URL must not persist raw.
 * Credential-free sources return byte-identical (no normalisation),
 * so local paths and plain URLs round-trip unchanged.
 */
export function stripStreamUrlCredentials(source: string): string {
  const url = parseUrl(source);
  if (!url) return stripCredentialsFallback(source);
  let stripped = false;
  if (url.username || url.password) {
    url.username = '';
    url.password = '';
    stripped = true;
  }
  if (dropSensitiveParams(url.searchParams)) stripped = true;
  const fragment = fragmentParams(url.hash);
  if (fragment && dropSensitiveParams(fragment)) {
    stripped = true;
    const rest = fragment.toString();
    url.hash = rest ? `#${rest}` : '';
  }
  return stripped ? url.toString() : source;
}

/**
 * Mask credential-shaped substrings inside free text (log lines,
 * errors): userinfo passwords, Bearer/Basic and other Authorization
 * schemes, api-key/cookie headers, JSON `"key": "value"` pairs, and
 * `key=value` assignments in query, form-body or bare form. Ordinary
 * parameters (`quality=hd`, `channel: 1`) stay readable.
 */
export function redactText(text: string): string {
  return text
    .replace(/(\/\/[^/@\s:]+):[^/@\s]+@/g, `$1:${MASK}@`)
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, `$1 ${MASK}`)
    .replace(/\b(authorization\s*:\s*)(?:[A-Za-z][\w-]*\s+)?[^\s,;]+/gi, (match, prefix: string) =>
      match.includes(MASK) ? match : `${prefix}${MASK}`,
    )
    .replace(
      /\b((?:x-)?api[-_.]?key\s*:\s*)[^\s,;]+/gi,
      (_match, prefix: string) => `${prefix}${MASK}`,
    )
    .replace(/\b((?:set-)?cookie\s*:\s*)([^\r\n]+)/gi, (_match, prefix: string, value: string) => {
      const masked = value.includes('=')
        ? value.replace(/([^=;\s]+)=[^;\s]*/g, `$1=${MASK}`)
        : value.replace(/^\S+/, MASK);
      return `${prefix}${masked}`;
    })
    .replace(
      /(["'])([A-Za-z0-9_.-]+)\1(\s*:\s*)(["']?)([^\s"',}]+)\4/g,
      (match, quote: string, key: string, colon: string, valueQuote: string) =>
        isSensitiveQueryKey(key)
          ? `${quote}${key}${quote}${colon}${valueQuote}${MASK}${valueQuote}`
          : match,
    )
    .replace(
      /(^|[#?&;\s"'([])([A-Za-z0-9_.-]+)=([^\s&;?#]+)/g,
      (match, prefix: string, key: string) =>
        isSensitiveQueryKey(key) ? `${prefix}${key}=${MASK}` : match,
    )
    .replace(
      /(^|[\s{,;"'([])([A-Za-z0-9_.-]+)(\s*:\s*)([^\s,;}]+)/g,
      (match, prefix: string, key: string, colon: string) => {
        // Header keys were masked above with their structure kept;
        // re-masking here would eat the cookie names / auth scheme.
        const normalised = key.toLowerCase().replace(/[-_.]/g, '');
        if (
          normalised === 'cookie' ||
          normalised === 'setcookie' ||
          normalised === 'authorization' ||
          normalised.endsWith('apikey')
        ) {
          return match;
        }
        return isSensitiveQueryKey(key) ? `${prefix}${key}${colon}${MASK}` : match;
      },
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
      'redactStreamUrl masks userinfo passwords and sensitive query/fragment values (incl. signed-URL X-Amz-*/X-Goog-*/legacy AWS/Google/CloudFront parameters and semicolon-joined segments); recents persist and display only the redacted form; redactText also masks Authorization/api-key/cookie headers and JSON/form credentials in log text.',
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
