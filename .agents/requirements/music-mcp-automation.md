# Music MCP & automation (slice 23)

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist.

The whole `music.*` tRPC surface already auto-projects as MCP tools
(ADR-0028). This slice closes the remaining MCP & automation parity
section: agent-grade playback control, music state as MCP resources,
music workflows as MCP prompts, confirmation gating for tag
write-back, natural-language smart playlists over the existing rules
API, and webhook automation hooks. No new dependencies, no profile
special cases: every capability is a general `music.*` procedure, so
the panel, chat agents, ACP agents and external MCP clients share one
API, one permission model and one confirmation gate.

## Pure logic — `packages/client/src/lib/music-automation.ts`

- `parseSmartPlaylistRequest(text)` — deterministic, explainable
  natural-language → `SmartPlaylistRules` parser (EN/CS/SK,
  diacritics-folded). Recognises favourites, never/not-recently/recently
  played, recently added, rating/BPM/energy/valence/danceability,
  lossless, known genres, quoted or `by/from/od` artists, decades and
  year bounds, duration bounds, most-played/recent/random limits and
  `N tracks` limits. Returns `{ name, rules, explanations }`; every
  rule carries a human explanation, and an unrecognised request still
  returns a valid empty-rules playlist rather than failing.
- Automation event catalogue: `track.change`, `playlist.created`,
  `playlist.updated`, `playlist.deleted`, `queue.changed`,
  `automation.test`.
- `validateWebhookUrl(url)` — http/https only, no embedded
  credentials, cloud-metadata hosts refused. LAN targets are allowed
  because subscription management is host-access gated (below).
- `buildAutomationEvent(type, payload, now)` — versioned envelope
  `{ id, type, createdAt, data }`; `webhookSignature(secret, body)`
  input is the exact JSON body (HMAC-SHA256, `sha256=<hex>` header,
  computed server-side with node:crypto).
- `summariseNowPlaying(queue, devices)` — queue current item plus the
  freshest device state, for the resource and the panel.

## Server — `packages/server/src/music-automation.ts`

Procedures (all auto-MCP):

- `music.nowPlaying` (query) — persisted queue, current item,
  shuffle/repeat, and per-device playback state.
- `music.playbackControl` — play/pause/toggle/next/previous/seek/
  volume queued to a named device or the freshest online device
  (freshest known device when none is online; plain error when the
  account has no device at all). Returns target + online flag.
- `music.playTracks` — resolve owned track ids or a library search
  query, replace / play-next / append the persisted queue, and queue
  a transfer+play command to the target device when one exists.
  Without a device the queue is persisted for the next client.
- `music.smartPlaylistFromText` — parse, preview count + matched ids,
  and optionally create the smart playlist in one call.
- Webhooks: `music.automationHooks` (list, secrets masked),
  `music.createAutomationHook` / `music.deleteAutomationHook` /
  `music.testAutomationHook` (host-access gated: a webhook makes the
  server call a user-chosen URL, including LAN addresses),
  `music.automationEvents` (recent events + delivery outcomes).
  Subscriptions and the last 50 events/deliveries persist per account
  in `data/music/automation/<userId>.json` (no schema change).
  Delivery is fire-and-forget POST JSON, no redirect following, 5 s
  timeout, retries at 30 s and 5 min (in-memory timers; a restart
  drops pending retries, recorded deliveries remain).

Event emission points: `recordPlay` → `track.change`; playlist
create/smart-create/rename/delete/set-tracks/add → `playlist.*`;
`playTracks` queue writes → `queue.changed`.

## MCP surface — `packages/server/src/mcp/create-mcp-server.ts`

- Resources: `dockflow://state/music/now-playing`,
  `dockflow://state/music/queue`, `dockflow://state/music/stats`
  (backed by `music.nowPlaying` / `music.queue` / `music.statistics`).
- Prompts: `dockflow_music_build_playlist` (mood/activity argument),
  `dockflow_music_rediscover`, `dockflow_music_focus_mix`. Prompts
  instruct the agent to preview via `music.smartPlaylistFromText` /
  `music.previewSmartPlaylist` before creating, and to respect the
  confirmation gate.

## Confirmation gating — `packages/server/src/mcp/classify-tool.ts`

Destructive music operations require the two-step confirmation:
playlist/file deletion already matched the destructive pattern;
tag write-back (`music.updateTrackMetadata`), playlist replacement
(`music.setPlaylistTracks`, `music.mergePlaylists`,
`music.dedupePlaylist`) and webhook management
(`music.createAutomationHook`, `music.deleteAutomationHook`) are
explicitly gated. Reads and ordinary writes stay ungated.

## Panel

Music sidebar gains an **Automation** section
(`music-automation-view.tsx`): now-playing readout, natural-language
smart-playlist builder (preview explanations + create), webhook
subscription list with create/test/delete and recent delivery
outcomes, and the MCP resources/prompts catalogue. EN/CS/SK strings;
the section joins the customisable sidebar-section list like every
other section.

## Verification

Unit tests (`.dev/tests/unit/music-automation.test.ts`): NL parser across
EN/CS/SK, webhook URL validation, event envelope, now-playing
summary, classify gating. Smoke (`.dev/scripts/music-automation-smoke.ts`):
procedure + MCP projection presence, NL preview/create against the
fixture library, playback queue write, webhook delivery to a loopback
receiver with signature check, resources/prompts registered.
