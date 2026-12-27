# Video Privacy & Safety — Contract (parity §28, slice 25)

Status: implemented (slice 25; parity 262 checked / 212 open).

## Goal

Every §28 box is a real mechanism, not a statement: network metadata
fetching is opt-in, watch history is account-only and clearable,
stream credentials are redacted everywhere they could surface, the
SSRF guard covers server stream fetching, host-access gating and
per-account isolation are audited as data, parental rating lock has
a PIN, and malformed media is contained by subprocess caps.

## Settings (`settings.json`, profile `video.json` layer can set)

- `video.networkMetadataFetch` (boolean, default `false`): opt-in
  for poster/subtitle/CDDB-class network fetching. Off = the panel
  refuses provider search/download before any request; local and
  embedded metadata always work.
- `video.parentalRatingCap` (select `off|g|pg|pg13|r`, default
  `off`): library items rated above the cap need the parental PIN.

## Pure engine (`src/lib/video-privacy.ts`)

- `redactStreamUrl(url)` — masks URL userinfo password and sensitive
  query values (`token`, `key`, `password`, `auth`, `signature`,
  `api_key`, …) for any scheme (http/rtsp/rtmp/srt/…); junk-tolerant,
  non-URL input returned with credential-shaped substrings masked.
- `streamUrlHasCredentials(url)`, `redactText(text)` for log lines.
- `metadataFetchAllowed(kind, optIn)` — poster/subtitle/cddb/metadata
  kinds require opt-in; local/embedded always allowed.
- Rating ladder `g < pg < pg13 < r < nc17`, `normaliseRating`,
  `ratingLocked(itemRating, cap, pinVerified)`.
- `VIDEO_PRIVACY_CATALOGUE` — the eight §28 mechanisms as data
  (surface, mechanism, where enforced) for panel + MCP + tests.

## Server (`src/server/video-privacy.ts`, auto-MCP)

- `video.privacyStatus` — catalogue + live facts (telemetry: none;
  history scope; SSRF guard policy; host-gated procedure families;
  per-account tables; ffmpeg caps).
- `video.redactStreamUrl` — redaction as a tool (agents never need
  to echo raw credential URLs).
- `video.clearWatchHistory` — zeroes position/play-count/watched/
  last-played for the caller's library rows only.
- Parental PIN: `video.parentalPinStatus/Set/Verify/Clear` — PIN
  stored only as salted SHA-256 under
  `data/video-privacy/<userId>.json` (per account, never returned);
  verify is constant-shape (unknown account = no PIN set).
- `video.ratingCheck` — rating + cap + pinVerified → locked verdict.

## Panel

- Sidebar `VideoPrivacySection`: opt-in toggle, rating-cap select,
  PIN set/verify/clear, clear-watch-history button, catalogue
  readout, redaction preview for a pasted URL. EN/CS/SK.
- Recents store and display redacted targets: `recordRecent` keeps
  the playable target only in-session; persisted/displayed recent
  entries carry the redacted form, so credentials never sit in
  localStorage or on screen raw.
- Subtitle provider search/download check the opt-in first and
  explain instead of fetching when off.

## Verification

Unit tests (`tests/unit/video-privacy.test.ts`): redaction matrix
(userinfo, query secrets, rtsp, junk), fetch policy, rating ladder
and lock verdicts, catalogue covers all eight §28 lines.
`scripts/video-smoke.ts`: procedure presence + malformed-media probe
(garbage file probe fails cleanly, pipeline stays up). Biome +
bun-build on touched files.
