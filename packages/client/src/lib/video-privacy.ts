/**
 * Video slice 25 (parity §28): privacy & safety engine. Pure — the
 * panel, the server procedures (auto-MCP) and the tests all read the
 * same redaction, fetch-policy and rating rules from here.
 */
export const SENSITIVE_QUERY_KEYS = new Set([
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
export const SENSITIVE_KEY_SUFFIXES = [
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
export const MASK = '\u2022\u2022\u2022';
export { isSensitiveQueryKey } from './is-sensitive-query-key';
export { stripCredentials as stripStreamUrlCredentials } from './strip-credentials';
export type MetadataFetchKind = 'poster' | 'subtitle' | 'cddb' | 'metadata' | 'local' | 'embedded';
export const VIDEO_RATINGS = ['g', 'pg', 'pg13', 'r', 'nc17'] as const;
export type VideoRating = (typeof VIDEO_RATINGS)[number];
export type ParentalRatingCap = 'off' | 'g' | 'pg' | 'pg13' | 'r';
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
