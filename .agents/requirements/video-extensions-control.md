# Video slice 21 — Extensions, Scripting & Control Interfaces (§25) <!-- req:video-extensions-control-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:video-extensions-control-0002 -->

## Pure engine — `packages/client/src/lib/video-extensions.ts` <!-- req:video-extensions-control-0003 -->

- Manifest model: `{ id, name, version, kind, description, enabled, <!-- req:video-extensions-control-0004 -->
  match: { hosts?, pathSuffixes?, urlIncludes? }, playlist?: { format:
  rss|atom|json|m3u|pls, itemsPath?, urlField?, titleField? },
  metadata?: { endpoint, provides: poster|subtitles|both },
  filter?: { chain }, source?: { urlTemplate } }` with kinds
  `source | filter | playlist-parser | metadata-fetcher`.
- `validateExtensionManifest(input)` → `{ ok, extension?, errors[] }`: <!-- req:video-extensions-control-0005 -->
  id slug, semver-ish version, kind, per-kind required block, endpoint /
  template URL rules (http(s), no embedded credentials, `{title}` /
  `{query}` placeholder required for metadata/source templates), filter
  chain allowlist, matcher sanity. Junk never throws.
- `normalizeExtensionState(input)` — per-account registry state <!-- req:video-extensions-control-0006 -->
  (user extensions + disabled built-in ids), junk-repaired, duplicate
  ids last-wins, capped.
- `BUILTIN_EXTENSIONS` — the shipped set as data: RSS/Atom podcast <!-- req:video-extensions-control-0007 -->
  resolver, M3U/PLS playlist resolver, JSON playlist resolver, generic
  poster/subtitle metadata template shape, and filter presets
  (warm film, mono, sharpen, denoise) over the allowlist.
- `matchExtensions(extensions, url)` — enabled extensions whose matcher <!-- req:video-extensions-control-0008 -->
  claims a URL, most specific first (host > suffix > substring).
- `resolvePlaylistWithExtension(extension, text, baseUrl)` — parse a <!-- req:video-extensions-control-0009 -->
  fetched feed/playlist body per the declared format into
  `{ title, url }[]` (RSS/Atom enclosure + media:content, JSON items
  path + fields, M3U/PLS via the existing parsers), relative URLs
  resolved, non-http(s) entries dropped, capped.
- `buildMetadataRequest(extension, { title, year })` / <!-- req:video-extensions-control-0010 -->
  `buildSourceUrl(extension, { query })` — template expansion with
  percent-encoding; refuses when the placeholder is absent.
- `validateFilterChain(chain)` — allowlisted filter names + numeric / <!-- req:video-extensions-control-0011 -->
  enum args only; returns the normalised chain or the refusal reason.
- Control catalogue as data: `VIDEO_CONTROL_ACTIONS` — every transport / <!-- req:video-extensions-control-0012 -->
  menu action with `{ id, label, commandId, mediaSessionAction?,
  remote: boolean, mcpTool? }`, plus `CONTROL_STATUS` for the honest
  limits (global hotkeys need the Tauri shell; web build states it).
- Media Session state builders: `mediaSessionMetadata({ title, artist, <!-- req:video-extensions-control-0013 -->
  album, artworkUrl })`, `mediaSessionPosition({ duration, position,
  rate })` (null when duration is unknown/non-finite, position clamped).
- Remote-control model: `REMOTE_COMMANDS` (play/pause/toggle/stop/ <!-- req:video-extensions-control-0014 -->
  seek±/seek-to/next/previous/volume/mute/rate), `normalizeRemoteCommand`
  (junk → null, values clamped), pairing-code shape
  (`isRemoteCode`, 8 chars unambiguous alphabet).

## Server — `packages/server/src/video-extensions.ts` <!-- req:video-extensions-control-0015 -->

Per-account extension state persists in Postgres-free form beside the <!-- req:video-extensions-control-0016 -->
other video account state: a JSON file under the account's video data
directory is **not** used — state rides the existing per-account
settings sync from the panel (localStorage + Postgres), and procedures
take the state as input where they need it. Procedures (protected;
fetching ones host-gated like network open):

- `extensionCatalogue` — built-ins, kinds, control actions, status. <!-- req:video-extensions-control-0017 -->
- `extensionValidate({ manifest })` — dry-run validation, plain errors. <!-- req:video-extensions-control-0018 -->
- `extensionResolve({ url, extensions })` — matchers over built-ins + <!-- req:video-extensions-control-0019 -->
  supplied user extensions; for a matched playlist parser, fetch the
  body through the stream guard (2 MiB cap) and return parsed items;
  for a source/metadata match, return the built request URL. No match
  is a plain empty result.
- `extensionMetadata({ extension, title, year })` — build the provider <!-- req:video-extensions-control-0020 -->
  URL, fetch guarded (1 MiB cap), extract poster/subtitle candidates
  (image/subtitle URLs in JSON or text) with the provider named.
- `remoteCreate` / `remoteStatus` / `remoteRevoke` — per-account <!-- req:video-extensions-control-0021 -->
  in-memory pairing (8-char code + 192-bit token, 12 h expiry,
  revocable); the panel polls `remotePoll` for queued commands and
  acks by sequence; `remoteCommand({ code, token, command })` enqueues
  from the phone surface (token is the credential, rate-capped queue).
  Commands are transport-only; no file/library access rides the remote.

HTTP surface: `GET /api/video/remote/<code>?token=…` serves a minimal <!-- req:video-extensions-control-0022 -->
self-contained remote web UI (transport buttons posting to
`POST /api/video/remote/<code>/command?token=…`), so a phone on the
tailnet/LAN controls playback without the full app. Wrong code/token
is a plain 403. Reachable only where the API is reachable — stated in
the panel; no public exposure is created.

## Panel — `VideoExtensionsSection` + wiring <!-- req:video-extensions-control-0023 -->

Sidebar section after Cast & DLNA: extension list (built-in + user, <!-- req:video-extensions-control-0024 -->
kind badges, enable/disable, remove user), import manifest JSON
(validate → plain errors or added), export state JSON, test-resolve a
URL (matched extension + parsed items, click to play), metadata lookup
for the current title, filter preset apply note (presets feed the
existing effects reopen path), control catalogue readout (command ids,
Media Session actions, MCP tools), remote pairing (create code + QR of
the remote URL, revoke, last command readout) with the panel polling
and executing queued commands against the live player. Omnibar
contribution for the Video panel (play/pause/seek/track/rate/quality
suggestions + submit verbs) and rebindable `video.*` key commands for
every control action, gated to the active Video panel. Media Session
completion in `use-video-playback`: artwork, playbackState and
position state beside the existing action handlers.

## Verification <!-- req:video-extensions-control-0025 -->

Unit tests `.dev/tests/unit/video-extensions.test.ts` (manifest validation <!-- req:video-extensions-control-0026 -->
matrix incl. credential/file-access refusals, state normalisation,
matcher specificity, RSS/JSON/M3U resolution, template encoding,
filter allowlist, control catalogue coverage, media-session builders,
remote command normalisation). Smoke additions in
`.dev/scripts/video-smoke.ts`: procedure presence + MCP projection, remote
token refusal at the HTTP handler, extension resolve over a fixture
feed body at engine level.

Status: built slice 21 (2026-12-27), parity 228 → 234 checked. <!-- req:video-extensions-control-0027 -->
