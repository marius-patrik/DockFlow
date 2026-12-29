# Music — panel contract

Status: partial (PRD §5.19). Panel id `music`, component
`src/panels/MusicPanel.tsx`. Parity 364/492 in
[`../requirements/music.md`](../requirements/music.md); full MIDI
parity is later direction. Parity work is deferred behind the
client-working freeze.

## Purpose

A Spotify/Apple Music-parity music app in the Dockflow shell over
the user's own library and sources: catalogue, playback, playlists,
discovery and listening history, for anyone.

## Behaviour

- Catalogue search across MusicBrainz, Deezer, iTunes and Discogs;
  lyrics; acquisition from the user's own sources with rights
  attestation.
- Client-device or server residency with a scored playback resolver;
  queue, playlists and smart playlists; library browsing with
  artist/album/genre/composer pages; metadata editing.
- Listening history and statistics, internet radio, podcasts, a Now
  Playing view with visualizers and synced lyrics.
- Server audio analysis (loudness/BPM/key/energy), automix and DJ
  tools, playlist import/export, discovery and enrichment.
- Social sharing with privacy controls, multi-device remote control,
  offline downloads with quality tiers, free and legal remote
  sources with licence badges, library health tools.
- Accessibility including voice commands and podcast transcripts.
- Tools live in the global toolbar, menus, keybindings and omnibar
  contributions; the panel body stays content-focused. Playback
  state survives panel close (shell-level playback persistence is a
  named open parity item).

## API / data

- tRPC router `music` (`src/server/music.ts` plus the
  `src/server/music-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.
- Per-account Postgres tables: `music_tracks`, `music_playlists`,
  `music_playlist_items`, `music_queue`, `music_history`,
  `music_acquisitions`, `music_stations`, `music_podcasts`,
  `music_podcast_episodes`, `music_podcast_bookmarks` and the social
  tables (`src/db/tables/music-*.ts`), with localStorage mirrors.
- Catalogue lookup, analysis, residency resolution and acquisition
  run server-side. Per-user service keys (fingerprinting, scrobbling)
  belong in the Keychain, encrypted per user; `.env` holds server
  secrets only — that wiring is backlog direction, host configuration
  is today's route.

## Configuration

- `settings.yaml` Music section (`music.*` keys): playback quality,
  library behaviour and panel customisation; list-shaped options
  (sections, EQ presets) edit in Music → Settings and store in the
  same per-account settings record.
- Shell-wide keys apply like every other panel. Every key has a live
  consumer; a setting that changes nothing is a bug.

## Invariants

- Acquisition records its rights attestation; remote sources carry
  licence badges so the legal basis stays visible.
- Residency is explicit per track: the resolver scores device vs
  server copies and playback reports which copy plays.
- Privacy controls gate every social surface; listening data stays
  per account.
- A parity box flips only on end-to-end verification; human and
  agent paths share procedures and gates.

## Verification

- `.dev/scripts/music-smoke.ts` plus the `.dev/scripts/music-*-smoke.ts`
  slice smokes exercise procedures and MCP projection; unit tests
  run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console.
- UI changes carry screenshots; behaviour changes flip the matching
  requirements box in the same change.

## Links

- PRD §5.19: [`../PRD.md`](../PRD.md)
- Requirements: [`../requirements/music.md`](../requirements/music.md)
- Plan: [`../notes/plans/music-app.md`](../notes/plans/music-app.md)
  (slice plans alongside it: `music-playback-engine.md`,
  `music-residency.md`, `music-acquisition.md`,
  `music-catalogue-depth.md`, `music-library-health.md`,
  `music-privacy.md`, `music-settings-depth.md` and the other
  `music-*.md` plans)
- Decisions: [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md),
  [`../decisions/0015-keychain-client-crypto-virtual-authenticator.md`](../decisions/0015-keychain-client-crypto-virtual-authenticator.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)
