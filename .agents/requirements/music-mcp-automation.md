# Music MCP & automation (slice 23) <!-- req:music-mcp-automation-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:music-mcp-automation-0002 -->

The whole `music.*` tRPC surface already auto-projects as MCP tools <!-- req:music-mcp-automation-0003 -->
(ADR-0028). This slice closes the remaining MCP & automation parity
section: agent-grade playback control, music state as MCP resources,
music workflows as MCP prompts, confirmation gating for tag
write-back, natural-language smart playlists over the existing rules
API, and webhook automation hooks. No new dependencies, no profile
special cases: every capability is a general `music.*` procedure, so
the panel, chat agents, ACP agents and external MCP clients share one
API, one permission model and one confirmation gate.

## Pure logic — `plugins/music/functions/music-automation.ts` <!-- req:music-mcp-automation-0004 -->

- `parseSmartPlaylistRequest(text)` — deterministic, explainable <!-- req:music-mcp-automation-0005 -->
  natural-language → `SmartPlaylistRules` parser (EN/CS/SK,
  diacritics-folded). Recognises favourites, never/not-recently/recently
  played, recently added, rating/BPM/energy/valence/danceability,
  lossless, known genres, quoted or `by/from/od` artists, decades and
  year bounds, duration bounds, most-played/recent/random limits and
  `N tracks` limits. Returns `{ name, rules, explanations }`; every
  rule carries a human explanation, and an unrecognised request still
  returns a valid empty-rules playlist rather than failing.
- Automation event catalogue: `track.change`, `playlist.created`, <!-- req:music-mcp-automation-0006 -->
  `playlist.updated`, `playlist.deleted`, `queue.changed`,
  `automation.test`.
- `validateWebhookUrl(url)` — http/https only, no embedded <!-- req:music-mcp-automation-0007 -->
  credentials, cloud-metadata hosts refused. LAN targets are allowed
  because subscription management is host-access gated (below).
- `buildAutomationEvent(type, payload, now)` — versioned envelope <!-- req:music-mcp-automation-0008 -->
  `{ id, type, createdAt, data }`; `webhookSignature(secret, body)`
  input is the exact JSON body (HMAC-SHA256, `sha256=<hex>` header,
  computed server-side with node:crypto).
- `summariseNowPlaying(queue, devices)` — queue current item plus the <!-- req:music-mcp-automation-0009 -->
  freshest device state, for the resource and the panel.

## Server — `packages/server/src/music-automation.ts` <!-- req:music-mcp-automation-0010 -->

Procedures (all auto-MCP): <!-- req:music-mcp-automation-0011 -->

- `music.nowPlaying` (query) — persisted queue, current item, <!-- req:music-mcp-automation-0012 -->
  shuffle/repeat, and per-device playback state.
- `music.playbackControl` — play/pause/toggle/next/previous/seek/ <!-- req:music-mcp-automation-0013 -->
  volume queued to a named device or the freshest online device
  (freshest known device when none is online; plain error when the
  account has no device at all). Returns target + online flag.
- `music.playTracks` — resolve owned track ids or a library search <!-- req:music-mcp-automation-0014 -->
  query, replace / play-next / append the persisted queue, and queue
  a transfer+play command to the target device when one exists.
  Without a device the queue is persisted for the next client.
- `music.smartPlaylistFromText` — parse, preview count + matched ids, <!-- req:music-mcp-automation-0015 -->
  and optionally create the smart playlist in one call.
- Webhooks: `music.automationHooks` (list, secrets masked), <!-- req:music-mcp-automation-0016 -->
  `music.createAutomationHook` / `music.deleteAutomationHook` /
  `music.testAutomationHook` (host-access gated: a webhook makes the
  server call a user-chosen URL, including LAN addresses),
  `music.automationEvents` (recent events + delivery outcomes).
  Subscriptions and the last 50 events/deliveries persist per account
  in `data/music/automation/<userId>.json` (no schema change).
  Delivery is fire-and-forget POST JSON, no redirect following, 5 s
  timeout, retries at 30 s and 5 min (in-memory timers; a restart
  drops pending retries, recorded deliveries remain).

Event emission points: `recordPlay` → `track.change`; playlist <!-- req:music-mcp-automation-0017 -->
create/smart-create/rename/delete/set-tracks/add → `playlist.*`;
`playTracks` queue writes → `queue.changed`.

## MCP surface — `packages/server/src/mcp/create-mcp-server.ts` <!-- req:music-mcp-automation-0018 -->

- Resources: `dockflow://state/music/now-playing`, <!-- req:music-mcp-automation-0019 -->
  `dockflow://state/music/queue`, `dockflow://state/music/stats`
  (backed by `music.nowPlaying` / `music.queue` / `music.statistics`).
- Prompts: `dockflow_music_build_playlist` (mood/activity argument), <!-- req:music-mcp-automation-0020 -->
  `dockflow_music_rediscover`, `dockflow_music_focus_mix`. Prompts
  instruct the agent to preview via `music.smartPlaylistFromText` /
  `music.previewSmartPlaylist` before creating, and to respect the
  confirmation gate.

## Confirmation gating — `packages/server/src/mcp/classify-tool.ts` <!-- req:music-mcp-automation-0021 -->

Destructive music operations require the two-step confirmation: <!-- req:music-mcp-automation-0022 -->
playlist/file deletion already matched the destructive pattern;
tag write-back (`music.updateTrackMetadata`), playlist replacement
(`music.setPlaylistTracks`, `music.mergePlaylists`,
`music.dedupePlaylist`) and webhook management
(`music.createAutomationHook`, `music.deleteAutomationHook`) are
explicitly gated. Reads and ordinary writes stay ungated.

## Panel <!-- req:music-mcp-automation-0023 -->

Music sidebar gains an **Automation** section <!-- req:music-mcp-automation-0024 -->
(`music-automation-view.tsx`): now-playing readout, natural-language
smart-playlist builder (preview explanations + create), webhook
subscription list with create/test/delete and recent delivery
outcomes, and the MCP resources/prompts catalogue. EN/CS/SK strings;
the section joins the customisable sidebar-section list like every
other section.

## Verification <!-- req:music-mcp-automation-0025 -->

Unit tests (`.dev/tests/unit/music-automation.test.ts`): NL parser across <!-- req:music-mcp-automation-0026 -->
EN/CS/SK, webhook URL validation, event envelope, now-playing
summary, classify gating. Smoke (`.dev/scripts/music-automation-smoke.ts`):
procedure + MCP projection presence, NL preview/create against the
fixture library, playback queue write, webhook delivery to a loopback
receiver with signature check, resources/prompts registered.
