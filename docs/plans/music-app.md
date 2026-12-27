# Plan + contract: Music app (Spotify + Apple Music parity, personal files)

Status: plan + prep only (2026-12-27). No implementation, no dependencies
installed. Checklist: `docs/parity/music.md` (443 boxes, all unchecked).
Dependency choices D1–D12 below need Patrik's picks before slice 1
(standing rule: discuss dependencies before adding features).

## Goal

A Dockflow panel that is a full music player at Spotify + Apple Music
parity and beyond, built only on OSS/free components and the user's own
files: local library with rich metadata, playlists (manual, smart,
collaborative), queue, synced lyrics, visualizers, podcasts/audiobooks,
internet radio, legal free/CC remote catalogues (Jamendo, Internet
Archive), the user's own servers (Subsonic/Navidrome, Jellyfin, WebDAV,
S3), scrobbling/stats, device handoff, offline downloads, DJ tools, and
server-side audio analysis (loudness, BPM, key, stems). No commercial
catalogue and no DRM circumvention — parity is in features and polish,
not in licensed content.

## Current state (audit, 2026-12-27)

- No music/audio code, panel, router, tables, or dependencies exist yet.
  No `ffmpeg` usage in the repo; binaries live in `~/workspace/tools/`
  (typst, pandoc, headless Chrome) — ffmpeg would join them.
- Panels register toolbar/context/keybinding/omnibar contributions;
  content-only panels with in-panel sidebars are the established shape.
  Playback must outlive the panel, so the engine is shell-level (like
  the clipboard manager / MCP UI host), with the panel as one surface.
- Server: Bun + tRPC + Postgres + websocket; heavy work already runs
  server-side (pandoc/Typst/pdf, OCCT kernel worker). Binary payloads
  travel base64 over tRPC today; audio streaming needs HTTP range
  requests on a dedicated route (see §5), not tRPC.
- Every `music.*` tRPC procedure becomes an MCP tool automatically
  (ADR-0028); destructive ops get confirmation gates.
- Host-access flag exists: filesystem roots, uploads, downloads, and
  tag write-back are host-gated; registration stays open.

## 1. Panel + shell contract

- Panel id `music`; pinned app entry, icon, i18n EN/CS/SK, MCP panel
  catalogue entry, heavy-panel prefetch policy (visualizer code lazy).
- In-panel sidebar (Library: Songs/Albums/Artists/Genres/Folders;
  Playlists incl. folders + smart; Radio; Podcasts; Sources), main
  content area per section, album/artist/playlist/genre pages.
- No secondary header inside the panel: transport, shuffle/repeat,
  queue, lyrics, devices, EQ, sleep timer live in the **global
  titlebar toolbar** via contributions; focused-target actions carry
  selection-scoped ops (play next, add to playlist, edit tags, …).
- Shell-level surfaces outside the panel:
  - Mini player bar (shell element, optional status-bar now-playing).
  - Playback engine singleton (survives panel close, tab churn).
  - Media Session + media keys; track-change notifications (opt-in).
  - PiP/fullscreen now-playing with lyrics/visualizer.
- Context-menu target types: `music-track`, `music-album`,
  `music-artist`, `music-playlist`, `music-queue-item`,
  `music-station`, `music-episode` — grouped actions, customisable.
- Omnibar: library search (tracks/albums/artists/playlists/lyrics),
  play commands. Command palette: transport + "play album/playlist X".
- Keybindings: space/k play-pause, j/l seek, n/p next/prev, s shuffle,
  r repeat, q queue, l lyrics — scoped to panel focus, rebindable,
  shell bindings win conflicts; global media keys always active.
- Explorer integration: open-with for audio files/folders, send-to
  Music library; context-bus item kinds for track/playlist (send to
  Chat/Percy/ACP).
- Persistence: library/queue/playlists/history in Postgres per account
  + localStorage mirror ("data everywhere"); queue and playback
  position survive reload; revisioned saves (ADR-0027).

## 2. Data model (server-authoritative)

Postgres tables (all per-account unless noted):

```ts
music_sources      { id, kind: folder|upload|subsonic|jellyfin|webdav|s3|jamendo|archive|radio|podcast,
                     name, config (encrypted where secret), enabled, lastScanAt, stats }
music_tracks       { id, sourceId, pathOrUri, format, codec, bitrate, sampleRate, bitDepth,
                     durationMs, sizeBytes, mtime, fingerprint?, waveformPeaks?,
                     loudnessLufs?, truePeak?, bpm?, musicalKey?, energy?,
                     title, artist, albumArtist, album, genre, year, trackNo, discNo,
                     composer, isrc, explicit, compilation, artworkId?, lyricsId?,
                     replayGainTrack?, replayGainAlbum?, rating, addedAt, missing }
music_albums       { id, title, albumArtist, year, genre, artworkId?, compilation, discCount }
music_artists      { id, name, sortName, imageId?, mbid?, bio?, followed }
music_artwork      { id, hash, mime, width, height, source }   // bytes on disk, thumbs generated
music_lyrics       { id, trackId, kind: plain|synced|word, body, source, offsetMs }
music_playlists    { id, name, description, coverArtworkId?, kind: manual|smart|generated,
                     rules? (smart), visibility, ownerId, folderId?, createdAt, updatedAt }
music_playlist_items { playlistId, trackId|remoteRef, position, addedBy, addedAt }
music_queue        { accountId, contextLabel, items[], currentIndex, positionMs, shuffle, repeat }
music_history      { id, trackId|remoteRef, startedAt, endedAt, msPlayed, completed, skipped, device }
music_favourites   { accountId, kind: track|album|artist|playlist|station, refId, createdAt }
music_stations     { id, name, streamUrl, homepage, favicon, country, genre, favourite }
music_podcasts     { id, feedUrl, title, image, autoDownload, retention }
music_episodes     { id, podcastId, guid, title, audioUrl, durationMs, positionMs, played, chapters }
music_devices      { id, accountId, name, kind, lastSeenAt, capabilities }
music_cues         { id, trackId, kind: hotcue|loop|bookmark, atMs, endMs?, label, colour }
```

Rules:

- A track is one audio file or one remote stream reference; CUE-sheet
  albums materialise as virtual tracks pointing at file + offset range.
- Metadata overrides live in the DB; tag write-back to files is an
  explicit, host-gated, undoable operation — scanning never mutates
  files.
- Artwork bytes live on disk under `data/music/artwork/<hash>` with
  server-generated thumbnails (64/128/256/512); DB holds hashes only.
- Remote catalogue items are references (`remoteRef` = source + id +
  licence), resolved to stream URLs at play time; they join playlists
  and history exactly like local tracks.
- Schema versioned; migrations forward-only, one step per version.

## 3. Server processing split (ADR-0017 tiers)

Server (authoritative, heavy):

- Library scan/watch, tag parse + write, artwork extract/thumbnail.
- Transcoding (ffmpeg): quality profiles, exotic-format decode,
  radio recording, mixtape/ringtone/clip export, stem separation.
- Analysis: loudness (EBU R128), BPM, key, waveform peaks,
  fingerprint (Chromaprint), lyrics transcription (later slice).
- Enrichment fetches: MusicBrainz, Cover Art Archive, LRCLIB,
  ListenBrainz, Radio Browser, Jamendo, Internet Archive — cached,
  rate-limited, attributed; no client-direct third-party calls.
- Search index, smart-playlist evaluation, recommendation/stats
  computation, Wrapped generation.
- Stream serving: range requests, transcode-on-demand with cache,
  DLNA push, multi-room coordination, device handoff state.

Client (frontend only):

- Rendering lists/pages/player/lyrics/visualizers; capturing commands.
- Audio rendering: decode + WebAudio graph (EQ, crossfade, gapless
  scheduling, visualizer analysers) — the playback equivalent of
  terminal rendering; no library/metadata logic client-side.
- Optimistic echo: queue/playlist/favourite edits apply instantly,
  reconcile on server revision; playback position reported throttled.
- Offline cache: downloaded files + artwork in Cache Storage/OPFS,
  eviction by quota; server remains authoritative.

Latency tiers:

- Tier 0 (instant, client): transport, seek within buffer, volume, EQ.
- Tier 1 (<300 ms LAN): play start from local file (range stream),
  queue edits, search (server index + client cache).
- Tier 2 (seconds, async jobs): scan, transcode, analysis, enrichment,
  stem separation — progress via websocket/SSE, cancellable.

## 4. Playback engine contract

- One engine per client, shell-level; state machine
  `idle|loading|playing|paused|buffering|error` published to all
  surfaces (panel, mini player, toolbar, status bar, MCP resource).
- Two-deck WebAudio graph: deck A/B `MediaElementSource` (or
  `AudioBufferSource` for short/cue tracks) → per-deck gain (crossfade
  curves) → EQ (biquad chain) → loudness gain → analyser taps
  (visualizers) → destination. Gapless = sample-accurate deck handoff
  with preloaded next track; automix aligns crossfade to analysed
  outro/intro energy.
- Stream URL per track: `GET /api/music/stream/:trackId?profile=…`
  with Range support; original file when codec is browser-playable,
  ffmpeg transcode otherwise (cached). Signed, session-scoped,
  host-access aware; no path leakage.
- Position/queue sync: server holds canonical queue + position per
  account; active device reports position every 5 s and on pause;
  handoff transfers queue + position + shuffle/repeat to target device.
- Errors: corrupt file → skip + surface; stream stall → retry with
  lower profile; all failures visible, never silent stalls.

## 5. API surface (tRPC `music.*` → MCP tools)

- Library: `sources.list/add/remove/scan`, `tracks.search/list/get`,
  `albums.*`, `artists.*`, `genres.*`, `folders.*`, `stats`.
- Metadata: `tracks.updateTags` (DB override), `tracks.writeTags`
  (host-gated, confirmation), `enrich.lookup/apply`, `artwork.set`.
- Playlists: `playlists.list/get/create/update/delete`,
  `playlists.addItems/removeItems/reorder`, `smart.preview/evaluate`,
  `playlists.import/export`, collaboration invites.
- Playback: `queue.get/set/insert/remove/reorder/clear`,
  `playback.state/report/handoff`, `devices.list`.
- History/stats: `history.list`, `stats.dashboard`, `stats.wrapped`,
  scrobble connection management.
- Remote: `radio.search/stations`, `podcasts.subscribe/episodes`,
  `catalogue.search` (Jamendo/Archive), `lyrics.get/fetch`.
- Jobs: `jobs.list/cancel` (scan/transcode/analysis progress).
- Destructive/secret ops (delete source/files, tag write-back, clear
  history) are confirmation-gated in MCP and host-gated in UI.
- Resources: `dockflow://state/music/{now-playing,queue,stats}`.
  Prompts: build-playlist, rediscover-library, focus-mix.

## 6. Remote sources & legality boundary

- Allowed: user's files; user's own servers (Subsonic/Navidrome,
  Jellyfin, WebDAV, S3, SMB/NFS mounts); CC/free catalogues with
  licence display (Jamendo, Internet Archive, Free Music Archive);
  internet radio streams; podcast RSS; metadata APIs (MusicBrainz,
  Cover Art Archive, LRCLIB, ListenBrainz, Radio Browser).
- Link-out only: Bandcamp/SoundCloud/YouTube pages (no scraping, no
  stream extraction contrary to terms).
- Never: commercial catalogue ripping, DRM circumvention, credential
  sharing for streaming services. Spotify/Apple parity is feature
  parity over personal + free content.
- Source plugin API: a source implements `search/browse/resolveStream/
  licence` so new legal catalogues land without core changes.

## 7. Dependency options (Patrik picks; recommendations first)

### D1. Client audio engine
- **Recommended: raw WebAudio + `<audio>` elements** — full control of
  gapless/crossfade/EQ/analysers, zero deps, matches final-architecture
  rule. Cost: we write the deck scheduler ourselves (~small).
- Howler.js — easy sprites/fades, but abstracts away the graph we need
  for EQ/visualizers/gapless; would fight it later.
- Tone.js — powerful music-production graph, heavy, wrong centre of
  gravity for a player.

### D2. Server media engine
- **Recommended: ffmpeg binary** in `~/workspace/tools/` (like
  typst/pandoc), spawned per job with caps — decode/encode everything,
  loudness, waveform, stems pre/post. Licence: LGPL build (avoid
  GPL-only codecs) keeps commercial options open.
- fluent-ffmpeg wrapper — unmaintained; spawn directly instead.
- WASM ffmpeg in client — violates server-processing rule, huge.

### D3. Tag parsing/writing (server)
- **Recommended: `music-metadata`** (MIT, TS) for reading all formats;
  write-back via ffmpeg `-metadata` + format-specific care, or
  `node-taglib-sharp` (LGPL) if write fidelity demands it.
- TagLib native binary — best write fidelity, extra native dep.

### D4. Fingerprinting / identification
- **Recommended: Chromaprint `fpcalc` binary** + AcoustID/MusicBrainz
  lookup — dedupe, auto-tag, identify. Free API key needed (Patrik).
- Essentia — richer analysis (BPM/key/mood), AGPL; see D6.

### D5. Lyrics source
- **Recommended: LRCLIB** (free, synced, no key) + embedded/sidecar
  first. Musixmatch/Genius — commercial terms, avoid as core.

### D6. Audio analysis (BPM/key/energy)
- **Recommended: ffmpeg loudness + aubio (GPL) or Essentia (AGPL)
  server binary** — pick by licence appetite; both server-only so
  copyleft exposure is contained but real if commercialising.
- Pure-TS DSP (meyda etc.) — weaker BPM/key accuracy, client-side.

### D7. Stem separation / karaoke
- **Recommended: Demucs (MIT) server job**, CPU-slow but async;
  cached per track. Spleeter (MIT, TF) — heavier runtime.

### D8. Visualizers
- **Recommended: custom WebGPU + Canvas2D analysers** (consistent with
  Image/Vector/3D final architecture) + **projectM** (LGPL, MilkDrop
  presets) via WASM as one preset engine.
- butterchurn (MIT, MilkDrop in WebGL) — easy, WebGL not WebGPU.

### D9. Remote catalogue clients
- **Recommended: direct REST clients we write** for Jamendo, Internet
  Archive, Radio Browser, MusicBrainz, ListenBrainz, LRCLIB — small,
  no SDK lock-in, server-side caching/rate limits.
- Subsonic API client (Navidrome/Airsonic) + Jellyfin client — write
  against their public APIs; no new deps.

### D10. Search index
- **Recommended: Postgres** (tsvector + trigram) — already the store,
  100k tracks trivial, no new service.
- Meilisearch/Typesense sidecar — nicer typo tolerance, extra service
  to run/backup; revisit only if PG search disappoints.

### D11. DLNA / casting
- **Recommended: minimal UPnP AVTransport client we write** (SSDP +
  SOAP) server-side for LAN renderers.
- Chromecast sender SDK — Google terms/registration; later, optional.

### D12. Scrobbling/stats
- **Recommended: ListenBrainz** (open, no key friction) + Last.fm
  optional (API key, Patrik's account).

## 8. Slices (each: contract-first, smoke test, atomic commit)

1. **Library + playback core** — folder source + scan (music-metadata),
   tracks/albums/artists, range streaming (original + ffmpeg transcode
   fallback), shell engine + mini player + panel browse, queue,
   playlists manual, favourites, history. Flips first parity boxes.
2. **Player polish** — gapless/crossfade, EQ, ReplayGain/loudness,
   lyrics (embedded/LRCLIB, synced), now-playing fullscreen, Media
   Session, visualizers v1 (spectrum/waveform/WebGPU).
3. **Metadata power** — tag editor + batch + write-back, MusicBrainz/
   Cover Art enrichment, fingerprint dedupe, smart playlists, search
   filters/columns.
4. **Remote sources** — radio (Radio Browser), podcasts RSS,
   Jamendo + Internet Archive catalogues, Subsonic/Jellyfin/WebDAV/S3
   sources, unified search.
5. **Stats & social** — dashboard, Wrapped, ListenBrainz/Last.fm,
   profiles/follow, collaborative playlists, group session/Jam.
6. **Devices & offline** — handoff/remote control, DLNA, downloads/
   offline cache, phone sync endpoint.
7. **Analysis & DJ** — BPM/key/energy, automix, DJ decks/cues/loops,
   stem separation/karaoke, mixtape/clip tools, projectM presets.

## 9. Verification

- `scripts/music-smoke.ts` per slice: scan fixture library (generated
  tones/tags via ffmpeg), tag round-trip, playlist/smart-rule eval,
  queue ops, stream range + transcode profile, MCP tool projection.
- Headless: panel browse, play/pause/seek with test account, queue
  persistence across reload, mini player after panel close.
- Parity boxes flip only after end-to-end verification; verify counts
  `docs/parity/music.md` once added to its parity list (slice 1).
- Bundle budget: panel + visualizers lazy; shell initial JS unchanged.

## 10. Risks / open questions for Patrik

- D1–D12 picks (recommendations above are the proposed defaults).
- AcoustID + Last.fm + Jamendo API keys (free) — needed at slices 3–5,
  stored in `.env`, never chat.
- ffmpeg build licence (LGPL vs GPL codecs) if Dockflow commercialises.
- Where the personal library lives (Mac folder over tunnel? VM disk?
  desktop?) — scan/stream performance and host-access roots depend on
  it; server-side path must be reachable from the VM.
- Multi-room sync and Chromecast are the least certain parity items;
  DLNA + handoff cover most real use first.
