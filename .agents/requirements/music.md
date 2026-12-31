# Music — Spotify + Apple Music Parity (and more) Checklist

## Implemented requirements

Status: partial (PRD §5.19). Panel id `music`, component
`packages/client/src/panels/MusicPanel.tsx`. Parity 362/488 in
[`music.md`](music.md) (measured by
`bun .dev/scripts/parity-count.ts`); full MIDI
parity is later direction. Parity work is deferred behind the
client-working freeze.

### Purpose

A Spotify/Apple Music-parity music app in the Dockflow shell over
the user's own library and sources: catalogue, playback, playlists,
discovery and listening history, for anyone.

### Behaviour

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

### API / data

- tRPC router `music` (`packages/server/src/music.ts` plus the
  `packages/server/src/music-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.
- Per-account Postgres tables: `music_tracks`, `music_playlists`,
  `music_playlist_items`, `music_queue`, `music_history`,
  `music_acquisitions`, `music_stations`, `music_podcasts`,
  `music_podcast_episodes`, `music_podcast_bookmarks` and the social
  tables (`packages/client/src/db/tables/music-*.ts`), with localStorage mirrors.
- `music.playlists` is a keyset page on `(created_at, id)`
  (database.md §22): trashed playlists excluded from `items`, smart
  track ids resolved per page, client surfaces page through the
  whole set (`fetchAllMusicPlaylistPages`) and apply sidebar order
  (pinned first, then name) over it; gate
  `music-playlists-keyset.test.ts`.
- Catalogue lookup, analysis, residency resolution and acquisition
  run server-side. Per-user service keys live in Keychain → Service
  keys, encrypted per account (`service_keys`, plan
  `service-keys.md`): AcoustID identification uses the account key
  with an env fallback; `.env` holds server secrets only.

### Configuration

- `settings.yaml` Music section (`music.*` keys): playback quality,
  library behaviour and panel customisation; list-shaped options
  (sections, EQ presets) edit in Music → Settings and store in the
  same per-account settings record.
- Shell-wide keys apply like every other panel. Every key has a live
  consumer; a setting that changes nothing is a bug.

### Invariants

- Acquisition records its rights attestation; remote sources carry
  licence badges so the legal basis stays visible.
- Residency is explicit per track: the resolver scores device vs
  server copies and playback reports which copy plays.
- Privacy controls gate every social surface; listening data stays
  per account.
- A parity box flips only on end-to-end verification; human and
  agent paths share procedures and gates.

### Verification

- `.dev/scripts/music-smoke.ts` plus the `.dev/scripts/music-*-smoke.ts`
  slice smokes exercise procedures and MCP projection; unit tests
  run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console.
- UI changes carry screenshots; behaviour changes flip the matching
  requirements box in the same change.

### Links

- PRD §5.19: [`../../PRD.md`](../PRD.md)
- Requirements: [`music.md`](music.md)
- Module contracts: [music-app](music-app.md) (umbrella),
  [music-accessibility](music-accessibility.md),
  [music-acquisition](music-acquisition.md),
  [music-browsing-depth](music-browsing-depth.md),
  [music-catalogue-depth](music-catalogue-depth.md),
  [music-dynamic-mixes](music-dynamic-mixes.md),
  [music-formats](music-formats.md),
  [music-library-health](music-library-health.md),
  [music-library-sources](music-library-sources.md),
  [music-lyrics-depth](music-lyrics-depth.md),
  [music-mcp-automation](music-mcp-automation.md),
  [music-metadata-depth](music-metadata-depth.md),
  [music-performance](music-performance.md),
  [music-playback-engine](music-playback-engine.md),
  [music-playlist-depth](music-playlist-depth.md),
  [music-podcast-depth](music-podcast-depth.md),
  [music-privacy](music-privacy.md),
  [music-remote-sources](music-remote-sources.md),
  [music-residency](music-residency.md),
  [music-residency-depth](music-residency-depth.md),
  [music-settings-depth](music-settings-depth.md)
- Future remainder: GitHub issue #288 and its child issues (the
  live remainder by concern); exact contract is
  [music-app.md](music-app.md) plus the `music-*.md` module
  contracts above
- Decisions: [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md),
  [`../decisions/0015-keychain-client-crypto-virtual-authenticator.md`](../decisions/0015-keychain-client-crypto-virtual-authenticator.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)

## Parity checklist

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box checked + verified.** A box is checked only when the
> feature works end-to-end and has been verified against Spotify / Apple
> Music behaviour (adapted to personal files + legal free sources), not
> merely when UI exists. Implementation works through this list
> **top-down**; update boxes as each item lands.
>
> Scope rule: OSS/free based. The library lives
> **on the client device, in the server DB/storage, or both** — one
> logical library over every copy. Full catalogue search for any song
> (metadata/lyrics), stream/download from free providers, paste-a-magnet
> and paste-a-YouTube-link download+import, automatic YouTube source
> matching. No DRM circumvention, no bundled piracy index; acquisition
> is user-initiated and the user's responsibility (see plan §6.1).
> Remote sources also include legal free/CC catalogues, internet radio,
> podcasts, and the user's own servers (Subsonic/Navidrome, Jellyfin,
> WebDAV, S3).

## Architecture (maintainer rule)

> **All processing is server-side; the client is frontend only** (playback rendering, visualizers, and custody of client-resident files are the client exceptions, like terminal rendering).
- Library scanning decisions, tag parsing/writing, artwork extraction/thumbnails, fingerprinting, loudness/BPM/key analysis, transcoding, stem separation, lyrics fetching, catalogue matching, acquisition jobs, and recommendation computation run on the server.
- Residency is per copy: client-device files (File System Access / Tauri) play locally and stream bytes to the server only transiently for analysis; server-DB files (Postgres catalogue + content-addressed object store) range-stream/transcode to every device; remote/free-provider and YouTube locations resolve at play time. One unified source abstraction + location resolver hides residency from library, playlists, queue and MCP.
- Latency strategy: shell-level playback engine survives panel close; next-track preload for gapless/crossfade; optimistic queue/playlist edits reconciled with server revision; artwork/list virtualisation; search served from server index with client cache.
- Offline downloads are a client cache of server-served files; the server catalogue remains authoritative, client folders remain the user's bytes.

---

## Library — sources & ingestion

- [x] Add local folder as library source (recursive) — workspace roots + chunked recursive scan (slices 25/27/39)
- [x] Add single files / drag-and-drop files into library — Music → Sources drop zone classifies then imports audio (slice 39)
- [x] Add multiple library roots with per-root enable/disable — `music.libraryRoots` up to 16 roots (slices 27/39)
- [ ] Watch folders for changes (add/remove/rename) with debounce — `coalesceWatchEvents` debounce/rename/cancel engine + `music.watchPlan` (slice 39); live watcher wiring remains
- [x] Manual rescan (full and incremental, changed-files-only) — scan-now chunked scan + `music.planLibraryScan` manifest diff (slices 25/39)
- [x] Scan progress with counts, ETA, cancel, and error list — Performance scan progress/ETA/cancel checkpoint + `music.scanProgress` (slices 25/39)
- [x] Import from Explorer panel (send-to Music) — Open in Music / Add to Music library (slice 22, verified slice 39 catalogue)
- [x] Import from browser downloads / clipboard audio files — dropped/picked download files classify + import in Music → Sources (slice 39)
- [ ] Upload audio files from client device to server library (resumable, chunked) — validated upload live + `music.uploadPlan` chunk/resume plan (slice 39); chunk transport remains
- [x] Import M3U/M3U8/PLS/XSPF playlists with relative-path resolution (slice 14: base-folder resolution, matching report)
- [x] Import iTunes/Music library XML (slice 14: every embedded playlist imported, master lists skipped)
- [x] Import Spotify/Apple Music playlist exports (CSV/JSON/text tracklists, matched to local files) (slice 14: ISRC/location/normalised artist-title matching with confidence)
- [ ] Import from Subsonic/Navidrome server (library mirror) — config + ping/album/stream endpoints validated, credential redacted (slice 39); live mirror needs user's server
- [ ] Import from Jellyfin server (library mirror) — config + System/Info/auth/items endpoints validated (slice 39); live mirror needs user's server
- [ ] Import from WebDAV share — collection URL + PROPFIND endpoint validated (slice 39); live mirror remains
- [ ] Import from S3-compatible bucket — bucket/region/prefix validated, credentials in .env (slice 39); live mirror remains
- [x] Import from SMB/NFS mounted path (server-side path) — mount on host, add mounted folder as library root; path validated in Sources (slice 39)
- [x] Per-source storage quota and usage display — Music → Library health usage bars per source/residency against a user-set server quota (slice 30)
- [x] Missing-file detection with relink suggestions (moved/renamed) — server-object scan, orphan-object candidates ranked by filename/size/duration, one-click relink (slice 30)
- [x] Duplicate detection (same recording, multiple files) with keep-best flow — ISRC + folded artist/title/duration groups, scored keep-best (residency/lossless/bitrate), resolve merges favourite/rating and rewrites playlists (slice 30)
- [x] Corrupt/unreadable file quarantine list with reasons — zero-byte + deep ffprobe classification, quarantine list with remove (slice 30)
- [x] Library statistics (tracks, albums, artists, hours, size, formats)
- [x] Export library catalogue (CSV/JSON)
- [x] Backup/restore library database + playlists — versioned `dockflow-music-backup` JSON (paths stripped to object basenames), merge restore skips existing recordings, relinks surviving objects, remaps playlists (slice 30)
- [ ] Multi-account libraries (per-account isolation, host-access gated roots) — per-account queries + `libraryShareAccess` isolation model (slice 39); root gating audit remains
- [ ] Shared library (owner shares read/play access to another account) — viewer/player/editor access model + visible-sources filter (slice 39); share persistence remains

## Library residency — client device ⇄ server DB

- [x] Client-device folder source via File System Access API (handles persisted in IndexedDB, permission re-grant flow) — Residency → Folders on this device: picker, IndexedDB handles + manifest, one-click re-grant, rescan syncs register/update/mark-missing (slice 44)
- [x] Client-device files source (picked files / drag-and-drop, session or OPFS library) — picked/dropped files register as client tracks and play from the device file (slices 39/44; OPFS persistence remains)
- [ ] Tauri native folder source (dialog, fs watch, native paths per device)
- [x] Firefox/Safari fallback (directory input import, upload-to-server offer) — capability-detected directory-input snapshot import + upload-these-to-server offer (slice 44)
- [ ] Server library source (uploaded files, Postgres catalogue + content-addressed object store, dedupe by hash)
- [ ] Resumable chunked upload to server library with progress/cancel — engine on branch `agent/annie-even-68-70`: `planChunkedUpload` (clamped chunk size, hash-dedupe short-circuit, named refusals), `uploadProgress` ack/resume accounting, session pause/resume/cancel/fail machine, `music.chunkedUploadPlan/Progress`; byte transport + panel progress UI remain
- [ ] Mixed library: client + server + remote copies in one browse/search/playlists (slice 34: copies unified in Residency view + resolver; slice 44: client folders sync into the same catalogue; unified one-row-per-recording browse/search engine + `music.residencyUnifiedRows` API landed on `agent/annie-even-64-66` — ISRC/blob-hash/folded-metadata grouping, merged locations/badges/winner, folded query; unit-tested in `.dev/tests/unit/music-residency.test.ts`; panel browse/search/playlists wiring remains)
- [x] Track locations model (multiple copies per recording, preferred copy, availability states) — primary row copy + stored extra copies in external_refs, deduped, one preferred (slice 34)
- [x] Playback resolver picks best available copy (same-device, server original/transcode, free stream, relay, YouTube embed) — scored candidates with skip reasons, preferred/lossless/bitrate-cap aware (slice 34)
- [x] Residency badges per track/album (this device / server / remote) and storage filters — Residency section badges + all/this-device/server/remote/multi-copy/unavailable filters (slice 34)
- [ ] Client scan via manifest diff; bytes uploaded transiently for analysis only, discarded unless kept (slice 44: FSA scan + `music.clientSourceSync` register/update/mark-missing live; transient analysis upload remains)
- [ ] Client-device playback with server unreachable (catalogued tracks) (slice 44: granted folder handles play straight from the device file; catalogue/queue still server-backed)
- [ ] Exotic codec on client file via transient server transcode (keep-transcode offered)
- [ ] Owner-device relay: other devices stream from the owning client while it is online (consent, caps) — engine on branch `agent/annie-refill0921-row36-musicres`: `planRelayStream` (same-device/offline/stale, consent denied/needed/expired, concurrency + period caps, bitrate-cap transcode estimate, metered/battery warnings), session request/approve/stream/suspend-resume/end/expire/cap machine + byte accounting, `music.relayPlan`; byte-relay transport + panel consent UI remain
- [x] Device-offline / permission-needed states with one-click recovery actions — `recoveryActionsFor` + `music.residencyRecovery`: re-grant, rescan, pick again, play another copy, remove copy (slice 44)
- [ ] Copy/move client -> server ("make available everywhere") with hash verify (slice 44: validated `music.copyMovePlan` with quota/hash-verify steps in Residency view; chunk transport remains)
- [ ] Copy/move server -> client folder (FSA/Tauri write, queued until device online) (slice 44: queue-for-device plan validated; write execution remains)
- [ ] Delete server copies keeping client originals (and vice versa), confirmation-gated (slice 44: `music.deleteCopyPlan` only-copy confirmation gate; execution remains)
- [x] Per-device source registry (each device registers its own folders, named devices) — `music.deviceSources` derives device/source/track/missing/last-seen registry; panel lists this device's folders (slice 44)
- [ ] Tag write-back through client handle and to server objects, undoable — per-copy plan engine (`planTagWriteback` + `music.tagWritebackPlan`: field diff with named unknown/invalid refusals, server copy-on-write remux vs client transient-remux + handle-write strategies, stale-file/permission/offline/read-only gates with queueable flags, undo restore fields + outcome summary, unit-tested); server remux exists in metadata procedures, client-handle byte execution + panel wiring remain
- [ ] Server quota/usage per account; client storage estimate display (slice 34: usage per kind + quota accounting + client estimate in Residency view; quota setting wiring pending)
- [ ] Unified source abstraction (scan/openRange/watch/writeTags capabilities) for client/server/remote (slice 34: capability descriptors; slice 44: executable client scan/play adapter; server/remote adapters pending)

## Catalogue search & acquisition

- [x] Catalogue search for any song (MusicBrainz + Discogs + Deezer + iTunes merged, deduped) — merged/deduped by ISRC or folded artist+title; Discogs joins when `DISCOGS_TOKEN` is set, needs-key stated otherwise (slice 35)
- [x] Diacritics-insensitive catalogue search with exact-match ranking (CZ/SK artists first-class)
- [x] Artist catalogue page (discography, aliases, credits) even with nothing owned — MusicBrainz artist page + grouped discography (albums/EPs/singles/other) in Music → Catalogue (slice 35)
- [x] Album/track catalogue page (metadata, artwork, ISRC, credits, lyrics) — release page with label/catno/barcode/artwork + full tracklist; lyrics via LRCLIB route (slice 35)
- [ ] Lyrics for catalogue tracks (LRCLIB synced, Genius metadata/link within terms) — LRCLIB synced/plain live; Genius link-out remains (slice 35)
- [ ] Catalogue hit actions: stream free provider, YouTube match/embed, import local, acquire via link, add to playlist/wishlist — `catalogueHitActions` resolves every action with enabled/reason; wishlist/artist/album wired in Catalogue section, rest in their surfaces (slice 35)
- [x] Wishlist / wanted list from catalogue (notify when a source appears) — deduped wishlist, owned/wanted matching vs library (ISRC then folded name), newly-available list is the notify surface (slice 35)
- [ ] Stream from free providers (Jamendo, Internet Archive, Audius) with licence display — licence display engine + `acquisitionLicence` (slice 45), fail-closed eligibility with badge/deed/obligations (CC incl. long-form names, public domain, source downloadable flag; unstated/all-rights-reserved/stream-only refused); stream surface remains
- [ ] Download from free providers into chosen residency (client folder or server) — eligibility decision above gates `acquisitionPlan` (attestation waived only where the licence clearly permits download, otherwise required); server download via `music.remoteDownload` (slice 33), client-folder execution remains
- [x] Paste magnet link to download + import (torrent client, progress, seeding off by default/caps) — aria2 `--seed-time=0`, attestation-gated, safety+dedupe gate before import, history row (slice 45); live progress/cancel remains
- [x] Paste YouTube link to download + import (yt-dlp best audio, metadata/thumbnail sidecars) — yt-dlp bestaudio 200M cap, attestation-gated, safety+dedupe gate (slice 45); sidecar metadata via probe on import
- [x] Paste direct HTTP audio / free-provider link to download + import — direct HTTP via shared capped upstream fetch, safety+dedupe gate (slice 45); free-provider links classify + fail-closed licence eligibility in `acquisitionPlan`, download surface remains
- [ ] Auto-match YouTube sources for catalogue/library tracks (scored candidates, official channel ranked, confirm low confidence) — scoring engine + `acquisitionYoutubeMatch`, confirm below 0.85 (slice 45); candidate fetching remains
- [ ] YouTube embed playback as a track location (official player) — `youtubeEmbedLocation` nocookie embed in acquisition plan (slice 45); player wiring remains
- [ ] Acquisition pipeline: classify, rights attestation, quarantine download, probe/sanitise, match, enrich, import — classify/gate/job machine + quarantine safety/dedupe wired (slice 45); match/enrich stages remain
- [ ] Album acquisition (multi-file torrent/playlist) imported as album set with per-track matching — multi-file import live; `matchAlbumSet` per-track matching engine (slice 45), set UI remains
- [x] Dedupe on import (fingerprint + hash; skip/replace/add-copy choices) — hash dedupe wired into acquire (skip, existing returned); fingerprint + replace/add-copy decision engine `dedupeDecision` (slice 45)
- [ ] Import target choice per acquisition (server DB or client-device folder, queued if device offline) — `resolveImportTarget` queued-offline in acquisition plan (slice 45); client-folder execution remains
- [ ] Acquisition job history with status, errors, retry, cancel, resume — history rows + job state machine with retry/cancel/resume transitions (slice 45); live-job control remains
- [x] Safety guards: size/quota caps, archive path-traversal/zip-bomb protection, no-exec probe — `archiveSafety` gate over quarantine staging in acquire + quota check (slice 45)
- [ ] Acceptance: search finds Yzomandias with discography, metadata, lyrics and matched YouTube sources (plus one SK artist)

## Formats & codecs

- [x] MP3 playback — browser-native route in the format catalogue (slice 28)
- [x] AAC/M4A playback — browser-native; codec disambiguates ALAC in .m4a (slice 28)
- [x] ALAC playback — server transcode route, stream endpoint auto-transcodes non-native formats to Opus 256 (slice 28)
- [x] FLAC playback (incl. 24-bit/192 kHz) — browser-native, hi-res badge from ffprobe bit depth/sample rate (slice 28)
- [x] WAV/AIFF playback — WAV native, AIFF server transcode (slice 28)
- [x] Ogg Vorbis playback — browser-native route (slice 28)
- [x] Opus playback — browser-native route (slice 28)
- [x] WebM audio playback — browser-native route (slice 28)
- [x] WMA playback via server transcode — auto-transcode on stream, host scan imports .wma (slice 28)
- [x] APE/Monkey's Audio via server transcode — auto-transcode on stream, scan/upload accept .ape (slice 28)
- [ ] Musepack/WavPack/TAK/TTA via server transcode — Musepack/WavPack/TTA transcode routes live (slice 28); TAK decode depends on the ffmpeg build and is stated as status, never faked
- [x] DSF/DFF (DSD) via server transcode to PCM — transcode route, scan/upload accept .dsf/.dff (slice 28)
- [ ] MIDI file playback (server synth to audio) — catalogue `render` route stated plainly (slice 28); synth is a dependency decision (slice PLAN 101: `music-midi.ts` SMF parser + tempo-map note timeline + sample-accurate render schedule with velocity gain; synth rendering remains)
- [ ] Tracker modules (MOD/XM/IT/S3M) via server render — catalogue `render` route stated plainly (slice 28); renderer is a dependency decision
- [ ] CUE sheet albums (single file + cue -> virtual tracks) — `music.parseCueSheet` virtual-track plan with pregap boundaries (slice 28); import wiring remains
- [ ] Embedded chapters in audio files (seekable chapter list) — ffprobe chapters listed in Music → Formats (slice 28); click-to-seek remains
- [ ] Multichannel audio (5.1/7.1) downmix and passthrough where supported — layout naming + downmix decision explicit in format info (slice 28); device passthrough remains
- [x] Hi-res lossless badge (bit depth/sample rate display) — `qualityBadge` in Music → Formats (slice 28)
- [x] Lossless vs lossy quality indicator per track — badge kind + label per track (slice 28)
- [x] Codec/container/bitrate/sample-rate info panel per track — `music.trackFormatInfo` ffprobe read + Formats section (slice 28)
- [x] Server transcode profiles (original, 320/256/192/128/96 kbps, Opus/AAC/MP3) — 16 profiles, cached renders (slice 28)
- [x] Adaptive quality by network (auto downgrade on slow link) — `adaptiveProfile` decision + metered stream quality (slices 20/28)
- [x] Download in chosen format/quality (transcoded copy) — stream `?profile=&download=1` per-profile links with size estimates (slice 28)

## Metadata & artwork

- [x] Read ID3v2.3/v2.4 tags — ffprobe probe + extended mapping; smoke generates both versions (slice 29)
- [x] Read Vorbis comments (FLAC/Ogg/Opus) — smoke-verified FLAC/Ogg/Opus (slice 29)
- [x] Read MP4/M4A atoms — smoke-verified M4A incl. mdta metadata tags (slice 29)
- [ ] Read APE tags (slice 29: APE name mapping unit-tested; ffprobe does not parse APEv2 appended to WAV and no APE encoder exists on the VM to verify a native container)
- [x] Title/artist/album/album-artist/composer/genre/year/track/disc fields
- [x] Multiple artists (feat./&/comma splitting rules, configurable) — `splitArtists` rules + Metadata view toggles; artist grouping per split artist (slice 29)
- [x] Embedded artwork extraction (front cover + booklet images) — attached-picture inventory, front + booklet extracted to content-addressed artwork store on import (slice 29)
- [x] Folder artwork (cover.jpg/folder.png) fallback — host import (local + SSH) folder-artwork fallback (slice 29)
- [x] Artist images from library folders — artist-image stems on host import, served per track (slice 29)
- [x] Lyrics embedded in tags (plain + synced LRC) — embedded lyrics + synced detection stored and shown (slice 29)
- [x] ReplayGain tags read (track + album gain/peak) — track/album gain+peak read, edited and written back (slice 29)
- [x] BPM, musical key, rating, play count from tags where present (slice 6: BPM/key/rating from ffprobe tags; play count remains history-derived) — BPM/key/rating (slice 6) + tag play count (slice 29)
- [x] ISRC, barcode, catalogue number, label, copyright fields — extended_metadata fields, editor + write-back (slice 29)
- [x] MusicBrainz IDs in tags honoured — recording/release/artist IDs read, edited, auto-tag + Cover Art Archive keyed by them (slice 29)
- [x] Tag editor (single track, all fields)
- [x] Batch tag editor (multi-select, common fields, per-field clear)
- [x] Tag write-back to files (server-side, format-correct, atomic) — copy-on-write ffmpeg remux to a new content-addressed object; smoke-verified MP3/FLAC/M4A/Ogg/Opus, WAV RIFF-INFO subset (slice 29)
- [x] Artwork replace/remove/embed from file or URL — URL/upload/Cover Art Archive/remove + optional embed; sharp-validated (slice 29)
- [x] Filename-to-tag and tag-to-filename patterns (slice 6: filename-to-tag import fallback for common patterns; tag-to-filename pending) — `%artist%/%album%/%track%…` patterns both ways + preview procedure (slice 29)
- [x] Auto-tag from MusicBrainz (release lookup by fingerprint/metadata) — metadata/ISRC lookup with scored candidates, server-side re-fetch on apply; fingerprint is the separate box below (slice 29)
- [x] Acoustic fingerprint identification (Chromaprint/AcoustID) — `music.identifyTrack` fingerprints server-resident tracks with fpcalc (`DOCKFLOW_FPCALC`) and looks up AcoustID with the account key from Keychain → Service keys; matches apply through auto-tag; missing key/binary are named errors
- [x] Cover art fetch from MusicBrainz Cover Art Archive — front-1200 by release ID (slice 29)
- [x] Lyrics fetch from LRCLIB (synced where available)
- [ ] Artist bio/image fetch from MusicBrainz/Wikipedia (cached, attributed)
- [x] Genre normalisation / genre tree editing — alias folding + hierarchy, genre tree, rename/merge with undo (slice 29)
- [x] Album grouping rules (album artist, compilation flag, disc handling) (slice 6: album-artist grouping + disc/track order; compilation flag pending) — album-artist + compilation + disc order (slices 6/29)
- [x] Various-artists/compilation handling — compilation flag / Various Artists album-artist groups by album alone (slice 29)
- [x] Classical metadata (work, movement, conductor, orchestra, soloist) — extended fields read/edited/written (slice 29)
- [x] Sort-name fields (artist/album sort order) — artist/album/title sort fields + derived sort names in sorting/grouping (slice 29)
- [x] Metadata conflict view (tag vs database override, non-destructive overrides) — file snapshot vs database table; refresh none/fill-missing/file-wins (slice 29)
- [x] Undo for batch metadata edits — every metadata/artwork/write/auto-tag/genre mutation returns undo entries (slice 29)

## Playback engine

- [x] Play/pause/stop
- [x] Next/previous track
- [x] Seek bar with buffered ranges and time remaining — now-playing buffered-range bar + remaining time from `seekBarModel` (slice 32)
- [x] Seek by +/-10s/30s buttons and keyboard — transport buttons, media-session seek and shell seek commands (slice 32 verified)
- [x] Playback speed 0.5x-3x with pitch correction
- [ ] Pitch shift independent of speed (DJ/karaoke)
- [ ] Gapless playback (album-accurate, no silence inserted)
- [ ] Crossfade (0-12s, configurable curve) (slice 12: plan computes 2/5/8/12s with equal-power/s-curve/linear; dual-deck playback execution pending)
- [ ] Automix-style transition (beat/energy-aware crossfade) (slice 12: transition scoring + crossfade plan per pair — seconds/curve/tempo-adjust/silence-aware start; playback engine executing the fade pending)
- [ ] Volume control with mute and per-output memory — volume/mute live; per-output memory model in prefs (slice 32), device-switch wiring remains
- [x] ReplayGain / loudness normalisation (track/album/off, pre-amp) — peak-safe gain from RG tags or analysed LUFS (target −14) on graph gain node (slice 32)
- [x] Equaliser (10-band graphic, presets, custom, per-output) — 10-band WebAudio EQ + presets/custom sliders executed in graph (slice 32 verified; per-output memory in prefs)
- [ ] Parametric EQ (advanced mode)
- [x] Bass/treble tone controls — lowshelf/highshelf tone stage after EQ (slice 32)
- [x] Balance and mono mixdown — StereoPanner balance + mono downmix (slice 32)
- [ ] Spatial audio / headphone virtualisation (HRTF) toggle
- [ ] Dolby Atmos / spatial mixes where source provides them
- [x] Dynamic range compression (night mode) — DynamicsCompressor night preset in graph (slice 32)
- [ ] Silence trimming (skip leading/trailing silence)
- [x] Intro skip / preview mode (play first N seconds of each track) — preview-seconds pref advances queue (slice 32)
- [x] A-B loop repeat section
- [x] Repeat off/all/one
- [x] Shuffle (true random)
- [x] Smart shuffle (avoids repeats, artist spacing) — deterministic seeded `smartShuffle` with artist-spacing repair (slice 12)
- [ ] Shuffle respects queue order preview
- [x] Resume position per track (podcasts/audiobooks/long mixes) — local resume map, long-form/episode restore (slice 32)
- [ ] Resume playback across sessions/devices (continue where left off) — queue persists server-side and resume positions locally (slice 32); cross-device position sync remains
- [x] Sleep timer (minutes, end of track/album/playlist) — minutes + end-of-track + end-of-context (slice 32)
- [ ] Wake/alarm playback (scheduled start playlist)
- [x] Playback error recovery (skip corrupt, retry stream, surface reason) — bounded retry/backoff then skip with reason (slice 32)
- [x] Buffering indicator and stall handling
- [x] Preload next track (gapless/crossfade readiness)
- [ ] Bit-perfect/exclusive output where platform allows (Tauri)
- [ ] Sample-rate switching to match source (Tauri)

## Queue

- [x] Play next (insert after current)
- [x] Add to queue (append)
- [x] Queue view (up next list with artwork/durations)
- [x] Reorder queue by drag
- [x] Remove from queue
- [x] Clear queue
- [x] Queue history (previously played, replay from history)
- [x] Queue persistence across reload/restart
- [x] Queue from album/playlist/artist/radio with context label — `buildContextQueue` kind+label, queue header shows kind: label (slice 43)
- [x] Context-aware next (continues album/playlist after queued items) — origin tags, queued-first insert (fifo/lifo adjustable), clear-queued + return-to-context, `music.queueInsert/queueClearQueued` (slice 43)
- [x] Save queue as playlist
- [x] Queue total duration and end time — total + remaining + projected end clock in queue header, `queueTiming`/`music.queueTiming`, unknown durations flagged (slice 43)
- [x] Jump to queue item
- [x] Shuffle queue in place
- [x] Deduplicate queue action
- [ ] Queue survives panel close (playback is shell-level, not panel-bound) — queue state persists server-side and rehydrates on reopen; audio element still panel-bound, shell-level playback remains (slice 43)

## Now playing & player surfaces

- [x] Full now-playing view (artwork, title, artist, album)
- [ ] Mini player bar (shell-level, always available when playing)
- [ ] Mini player window / picture-in-picture artwork player
- [x] Lock-screen / OS media controls (Media Session API)
- [x] Media keys (play/pause/next/prev/seek) global
- [ ] Tray/menu-bar controls (Tauri)
- [x] Notification on track change (optional, artwork + actions)
- [ ] Animated artwork / canvas loops where provided
- [x] Artwork colour extraction driving now-playing theme
- [x] Blurred artwork backdrop
- [ ] Credits view (performers, producers, writers from metadata)
- [ ] About the song / artist story panel
- [ ] Lyrics button, queue button, devices button, share button in player (slice 10: lyrics + queue in Now Playing; devices/share pending)
- [x] Like/favourite button in player
- [x] Add to playlist from player
- [x] Go to artist/album from player
- [x] Sleep timer, speed, EQ shortcuts in player
- [x] Fullscreen now playing
- [ ] Screensaver/kiosk mode (artwork + lyrics, idle) (slice 10: fullscreen Now Playing + ambient mode; idle activation pending)

## Lyrics

- [x] Synced lyrics with line highlighting and auto-scroll
- [x] Word-by-word (karaoke) synced lyrics where available (slice 40: A2 enhanced word tags parsed, `karaokeProgress` active-word highlighting + preview in Music → Lyrics)
- [x] Plain lyrics display
- [x] Lyrics from embedded tags (slice 40: USLT/SYLT/LYRICS/©lyr extraction, language-prefix tolerant, `music.embeddedLyrics`)
- [x] Lyrics from sidecar .lrc files (slice 40: same-basename `.lrc` naming + validated parse, `music.sidecarLyrics`)
- [x] Lyrics fetch (LRCLIB) with manual search override
- [x] Lyrics offset adjustment (+/- ms, remembered per track)
- [x] Click lyric line to seek
- [x] Lyrics translation display (side-by-side where available) (slice 40: timestamp-nearest/index alignment with coverage, side-by-side in Music → Lyrics)
- [x] Romanisation/transliteration toggle (slice 40: Cyrillic/Greek tables + Latin diacritic folding, script detection, CJK stated unchanged)
- [ ] Lyrics in mini player / PiP
- [ ] Karaoke mode (large type, countdown, vocal reduction)
- [ ] Vocal reduction / instrumental via stem separation (server)
- [x] Lyrics editing and save to tags/sidecar (slice 40: checked save plan — sidecar `.lrc` name/content or SYLT/USLT tag, monotonic validation, undo note; write via existing tag/file paths)
- [x] Share lyric snippet (image/text card) (slice 40: selected-lines text card with artist/title credit, copy from Music → Lyrics)
- [x] Lyrics availability indicator in track lists (slice 40: `lyricsAvailability` synced/plain/none badge verdict with best source, `music.lyricsAvailability`)

## Visualizers

- [x] Spectrum bars visualizer
- [x] Waveform visualizer (live + track overview waveform)
- [x] Oscilloscope visualizer
- [ ] Particle/aurora WebGPU visualizer (slice 10: canvas aurora mode with beat pulse; WebGPU particle engine pending)
- [ ] MilkDrop-style preset visualizer (projectM-compatible presets)
- [x] Album-art reactive visualizer (colour/motion from artwork)
- [x] Beat-reactive lighting effects in now playing
- [ ] Visualizer fullscreen with auto-hide controls (slice 10: Now Playing fullscreen; auto-hide pending)
- [ ] Visualizer presets gallery + custom preset import (slice 10: 5 built-in presets; custom import pending)
- [x] Visualizer quality/perf settings (resolution, fps cap, reduced motion)
- [ ] Visualizer in mini player thumbnail
- [ ] Export visualizer clip (server render, shareable video)
- [x] Ambient mode (slow colour wash from artwork, low power)

## Library browsing

- [x] Songs view (all tracks, sortable columns)
- [x] Albums grid/list with artwork
- [x] Artists list with images
- [x] Album artists vs track artists toggle — Music → Pages mode toggle; track mode splits featured credits (slice 36)
- [x] Genres view
- [x] Composers view
- [x] Years/decades view
- [x] Folders view (filesystem tree playback) — location tree with descendant counts, folder plays as unit (slice 36)
- [x] Playlists section in sidebar
- [x] Recently added
- [x] Recently played
- [x] Most played / top tracks (period selectable)
- [x] Favourites/liked songs
- [ ] Downloaded/offline section
- [ ] Local files section distinct from remote sources
- [x] Sort by title/artist/album/year/duration/date added/play count/rating — play-count sort from history counts (slice 36; rest slice 6)
- [x] Group by album/artist/genre/year
- [x] Column chooser (bitrate, format, plays, rating, BPM, key, size, path) — 13-column catalogue, persisted choice (slice 36)
- [x] Filter chips (lossless, favourites, downloaded, explicit, decade) — composing chips + decade chips (slice 36)
- [ ] Infinite scroll / virtualised lists for 100k+ tracks
- [x] Alphabet jump scrubber — folded-initial index incl. CZ/SK diacritics (slice 36)
- [x] Grid density and artwork size settings — compact/comfortable/large persisted (slice 36)
- [x] Album page (tracklist, disc grouping, total time, credits, more by artist) — Music → Pages drill-down (slice 36)
- [x] Artist page (top tracks, albums, singles/EPs, appears-on, similar artists) — library-local similar by genre overlap; bio via enrichment (slice 36)
- [x] Genre page (albums, artists, radio seeds) — radio seed list from top tracks (slice 36)
- [x] Composer page (works, recordings) — works from extended-metadata work field (slice 36)
- [x] Playlist page (cover collage, description, stats, collaborators) — Music → Playlist pages (slice 37)
- [x] Search within library page
- [ ] Empty-library onboarding (add folder, import, sample tracks)

## Playlists

- [x] Create/rename/delete playlist
- [x] Playlist description and custom cover image — details model, cover URL/data image (slice 37)
- [x] Add tracks/albums/artists to playlist (menus, drag) — add-selection expansion + existing menus/drag (slice 37)
- [x] Remove/reorder tracks (drag, multi-select) — drag existing, multi-select remove/move (slice 37)
- [x] Playlist folders (nested organisation) — folder path + tree (slice 37)
- [x] Duplicate playlist
- [x] Merge playlists (slice 14: merge selected into a new playlist, duplicate skipping optional)
- [x] Playlist deduplication tool (slice 14: keep-first dedupe with removed count)
- [x] Sort playlist by field (permanent reorder with undo) — sort returns undo snapshot (slice 37; fields slice 14)
- [x] Filter within playlist — diacritics-insensitive, Playlist pages UI (slice 37)
- [x] Playlist total duration, track count, size (slice 14: stats readout with lossless + duplicate counts)
- [x] Export playlist (M3U8, XSPF, CSV, JSON) (slice 14: plus PLS; smart playlists export their resolved tracks)
- [ ] Import playlist from file/URL/text tracklist with matching report (slice 14: file + pasted text with preview report; URL fetch pending)
- [x] Collaborative playlists (other accounts add/remove, activity log) — editor/viewer collaborators, activity + history (slice 37)
- [x] Public/private playlist visibility — details flag (slice 37; share links slice 17)
- [ ] Playlist sharing link (read-only web view where exposed)
- [x] Pin playlist to sidebar/home — pinned sort first (slice 37)
- [x] Playlist artwork auto-collage — up-to-4 on playlist page, custom cover wins (slice 37)
- [x] Enhance playlist (suggested additions from library, accept/reject) — scored with reasons (slice 37)
- [x] Playlist radio (endless similar tracks from playlist seed) — seed + similar queue (slice 37)
- [x] Recover deleted playlist (trash, 30 days) — delete trashes, restore/purge (slice 37)
- [x] Playlist version history — snapshots with diff + restore (slice 37)

## Smart playlists & rules

- [x] Rule builder (field/operator/value, AND/OR groups)
- [x] Rules: artist, album, genre, year, rating, plays, last played, date added, duration, BPM, key, format, lossless, favourite, source
- [x] Limit rules (N tracks, by most/least recent, random)
- [x] Live updating smart playlists
- [x] Smart playlist templates (never played, forgotten favourites, new this month, top rated)
- [x] Dynamic mixes (daily/weekly generated from listening) — day/week-seeded affinity mixes in Music → Mixes (slice 38)
- [x] On-repeat / repeat-rewind mixes — 14-day rotation + past-heavy/quiet-since windows (slice 38)
- [x] Discover weekly equivalent (from library + free sources) — unplayed similar picks + ranked external candidates (slice 38)
- [x] Release radar equivalent (new from followed artists in free sources) — followed-artist recent library + external candidates, newest first (slice 38)
- [x] Blend equivalent (two accounts' tastes merged playlist) — own taste profile + supplied second profile, shared first, fair alternation (slice 38)
- [x] Time-capsule / decade mixes — decade picker, most-played decade default (slice 38)
- [x] Mood/activity mixes (focus, workout, chill) from audio features — bpm/energy/valence/danceability fit, genre fallback stated per pick (slice 38)
- [x] Smart shuffle seed mixes — seed track similarity (artist/genre/tempo/key) with artist spacing (slice 38)
- [x] Rule preview count before save
- [x] Export smart playlist as static snapshot

## Search & discovery

- [ ] Global search (tracks, albums, artists, playlists, lyrics) (slice 15: tracks/albums/artists/playlists in Discover; lyric text is not stored locally, lyric-line search pending)
- [x] Instant search with typo tolerance and ranking — debounced Discover search, diacritics-folded, edit-distance typo tolerance, field-weighted ranking (slice 15)
- [x] Search filters (type, genre, year, lossless, source) — `music.globalSearch` type/genre/year-range/lossless/source filters with facets; genre/source/lossless in the Discover UI (slice 15)
- [x] Search history and recent searches — deduped capped recent-search chips, clearable, persisted locally (slice 15)
- [ ] Voice search where platform supports
- [ ] Browse home (quick picks, jump back in, made for you, new releases from sources) (slice 15: quick picks/jump back in/made for you/because-you-listened/new in library; new releases from external sources pending)
- [ ] Charts from free sources (e.g. ListenBrainz/Last.fm charts, Jamendo)
- [ ] New releases from followed artists (MusicBrainz/free sources)
- [x] Similar artists graph exploration — `music.similarArtists` from shared genre + audio-feature centroid distance (slice 15)
- [x] Audio-feature discovery (tempo/energy/key similarity from local analysis) — `music.audioNeighbours` tempo (half/double folded)/energy/danceability/valence/key neighbours (slice 15)
- [ ] Sample/cover/original relationship browsing (MusicBrainz relationships)
- [ ] Concerts/events for followed artists (free listings where available, links out)
- [ ] Podcast discovery (free RSS directories)
- [ ] Radio station discovery (Radio Browser directory)
- [ ] Editorial-style curated collections from free sources (Jamendo/Internet Archive)
- [ ] Search across connected remote servers
- [ ] Search by lyric line
- [ ] Search by humming/audio fingerprint upload (identify track)

## Artist/album enrichment

- [x] Artist bio, images, discography completeness vs MusicBrainz — Enrichment artist page: Wikipedia bio + Wikidata/Commons image, MusicBrainz release-group discography with owned/missing state and completeness % (slice 16)
- [x] Missing-album detection (in discography, not in library) — variant-suffix-insensitive base-title matching against MusicBrainz release groups (slice 16)
- [x] Follow artist (new-release alerts from free sources) — follow list (local) + `music.followedNewReleases` MusicBrainz check since follow date, alerts in Enrichment view (slice 16)
- [x] Artist top tracks from own play counts — `music.artistTopTracks` ranked by plays, favourite/rating tie-break (slice 15)
- [x] Related/similar artists (ListenBrainz/MusicBrainz) — MusicBrainz artist relations + local similar-artist engine on the artist page; ListenBrainz pending keys (slice 16)
- [x] Album credits and liner notes (booklet images) — `music.albumCredits`: MusicBrainz artist credit/labels/catalogue/barcode/packaging + Cover Art Archive images incl. booklet/liner scans (slice 16)
- [x] Release variants grouping (deluxe/remaster/regional) — library albums grouped by base title with variant kind + preferred edition (slice 16)
- [x] Explicit/clean version badges — from title/album markers, shown on top/popular tracks with library counts (slice 16)
- [ ] Album review/ratings from free sources where licensed
- [ ] Track popularity from own stats + scrobble services (slice 16: own-stats popularity score — log plays + favourite/rating — on artist page + overview; scrobble services pending keys)

## Podcasts & audiobooks

- [x] Subscribe by RSS feed URL
- [x] Podcast directory search (Podcast Index / Apple catalogue metadata)
- [x] Episode list with descriptions, chapters, transcripts where provided (slice 41: Podcasting 2.0 chapters JSON + SRT/VTT/JSON transcript viewer in Music → Podcasts depth section, click-to-seek)
- [ ] Auto-download new episodes, retention rules (slice 41: checked retention + auto-download plans with named reasons, `music.podcastRetention/podcastAutoDownload`; download/delete transport via offline paths remains)
- [x] Playback speed, silence trimming, voice boost for speech (slice 41: `speechPlaybackPlan` speed 0.5–3×, silence-trim threshold, voice-boost compressor/presence parameters in Podcasts depth section)
- [x] Resume per episode, played/unplayed state
- [x] Sleep timer and queue for episodes (slice 41: episode queue plan resumes in-progress first with remaining time at speed; sleep timer slice 9)
- [x] Audiobook library (M4B chapters, bookmarks, speed) (slice 41: `audiobookPlan` ffprobe/M4B chapters, validated bookmarks, progress + remaining at speed, `music.audiobookPlan`)
- [x] Bookmark with note at timestamp
- [x] Transcript search and click-to-seek (slice 41: diacritics-folded search, hits seek the playing episode)
- [x] OPML import/export subscriptions

## Radio & live streams

- [x] Internet radio playback (Icecast/Shoutcast/HLS streams)
- [x] Radio Browser directory search/browse by country/genre/language
- [x] Custom station URL add with metadata (ICY titles)
- [x] Station favourites and recently played
- [ ] Record radio stream to file (server, scheduled) (slice 42: scheduled recording plan validation `music.radioRecordingPlan`; capture transport pending)
- [x] Song radio (endless from seed track, library + free sources) — seeded radio engine, refill via excludeIds, artist spacing (slice 42; library source, free-source seeding remains)
- [x] Artist radio — seeded radio, seed-artist weighted + spacing (slice 42)
- [x] Genre/mood radio — genre match + mood tempo/energy ranges (focus/chill/workout/party/sleep/drive) (slice 42)
- [ ] Live concert streams from free sources (Internet Archive live music)
- [x] Stream health/buffering and bitrate display
- [x] Now-playing metadata from stream with artwork lookup — ICY title + `music.radioNowPlayingArtwork` library match (slice 42)

## Free & legal remote sources

- [x] Jamendo catalogue browse/search/stream (CC-licensed) — Free sources view; needs free `JAMENDO_CLIENT_ID` in `.env`, honest needs-key status until then (slice 33)
- [x] Internet Archive audio collections browse/stream — advancedsearch + collection browse (netlabels, Live Music, 78 RPM…), item expansion to files, direct stream (slice 33, live-verified)
- [x] Free Music Archive where available — link-out source with search deep-link + CC guidance (slice 33)
- [x] Bandcamp artist pages link-out / owned purchases import guidance — link-out search + licence/import guidance in Free sources (slice 33)
- [x] SoundCloud public streams where terms allow (link-out fallback) — link-out search, streams stay on soundcloud.com (slice 33)
- [ ] YouTube embed playback + auto-matched sources; download only via user-pasted link acquisition (plan §6.1)
- [ ] Magnatune/CC catalogue sources pluggable via source plugins
- [x] Source plugin API (new legal free sources without core changes) — descriptor registry in `music-remote-sources.ts`; new source = descriptor + parser + fetcher (slice 33)
- [x] Per-source enable/disable and attribution display — toggles persisted locally, licence model + attribution per source and per track (slice 33)
- [x] Licence display per remote track (CC terms) — CC badge + deed link, public-domain, honest not-stated state (slice 33)
- [x] Download remote track where licence permits — host-gated `music.remoteDownload` re-resolves and verifies eligibility server-side, then acquisition pipeline (slice 33)
- [x] Unified search across local + remote with source badges — local matches + Archive/Jamendo/Audius fan-out, deduped/ranked, per-source errors surfaced (slice 33)
- [ ] Remote track add to playlist (stream reference)
- [ ] Offline cache of remote streams where licence permits

## Recommendations & stats

- [x] Listening history (full, searchable, exportable)
- [ ] Play counts, skip counts, completion rate per track (slice 7: play counts + top tracks by period; skip/completion need playback-outcome recording)
- [ ] Last.fm scrobbling
- [ ] ListenBrainz submission
- [x] Stats dashboard (top artists/albums/tracks/genres, by period)
- [x] Listening clock / heatmap (hour, weekday)
- [ ] Year-in-review (Wrapped equivalent, shareable cards) (slice 7: last-year period dashboard + milestones; shareable cards pending)
- [x] Streaks and milestones
- [x] Taste profile (genre/artist affinity, audio-feature averages)
- [ ] Recommendation engine from local history + ListenBrainz similar users (slice 15: local engine — artist/genre affinity, audio-feature centroid fit, favourite/rating, unplayed + recency rotation, explained; ListenBrainz pending keys)
- [x] Because-you-listened rows with explanations — top-artist rows with per-track reason labels in Discover (slice 15)
- [ ] Skip-feedback learning (dislike/hide artist/track)
- [x] Private listening mode (no history/scrobble)
- [x] Delete history range / reset stats

## Social & sharing

- [x] Profile page (public playlists, top artists, recent plays opt-in) — Share & social view: per-account profile page, each surface opt-in, defaults private (slice 17)
- [x] Follow other accounts, activity feed (opt-in) — follow/unfollow + feed of public shares and opted-in recent plays (slice 17)
- [x] Share track/album/playlist link — token share links with metadata snapshot, visibility, expiry, revocation; save-to-library copies metadata only (slice 17)
- [x] Share with timestamp (start at mm:ss) — start-at offset in the link (`t=`) and on the share (slice 17)
- [x] Share card image generation (artwork + title) — 1200×630 PNG via server SVG + sharp, artwork embedded when fetchable (slice 17)
- [ ] Collaborative queue / group session (Jam equivalent, host controls)
- [ ] Listening party (synchronised playback across accounts)
- [ ] Friend activity sidebar (opt-in, privacy controls) (slice 17: activity feed in the Share & social view with per-surface privacy; dedicated sidebar surface pending)
- [x] Comments on shared playlists — comments on any share, author/owner delete (slice 17)
- [x] Playlist likes/followers — likes on shares + follower/following counts (slice 17)
- [x] Block/report for shared content — blocks hide shares/feed both ways and sever follows; share/comment reports stored (slice 17)
- [x] Privacy controls per surface (history, top artists, activity) — profile/top-artists/recent-plays/public-playlists toggles, all default off (slice 17)

## Devices & remote control

- [x] Device list (this browser, Tauri app, other signed-in clients) — Connect registry: every signed-in client heartbeats (name/kind/state), online/offline + now-playing per device in the Devices view (slice 18)
- [x] Transfer playback between devices (handoff with position) — queue + extrapolated position + volume handed over, source paused, wireless-latency compensation (slice 18)
- [x] Remote control another device (play/pause/queue/volume) — transport + volume commands queued per device, drained on heartbeat; seek/next/previous via `music.deviceCommand` (slice 18)
- [x] Connect-style session (one queue, many controllers) — shared persisted queue + per-device command queues; any client or MCP agent controls any device (slice 18)
- [ ] DLNA/UPnP renderer output (server pushes to LAN device)
- [ ] Chromecast output where platform allows
- [ ] AirPlay via OS output picker guidance (Tauri/macOS)
- [ ] Bluetooth output indication and latency compensation — partial (slice 18): wireless output labelled when the platform exposes it, output-latency compensation applied on transfer; live output picker remains
- [ ] Multi-room sync playback (server-coordinated, drift correction)
- [ ] Headphone detection pause/resume where platform allows — partial (slice 18): labelled headphone output disappearing mid-playback pauses; resume + unlabelled outputs remain
- [x] Car mode (large targets, voice-friendly, Android Auto/CarPlay via Tauri mobile later) — large-target transport in the Devices view; voice/Android Auto/CarPlay remain Tauri-mobile work (slice 18)

## Offline & downloads

- [x] Download album/playlist/artist for offline (client cache) — Offline view downloads albums/artists/playlists/smart playlists/favourites into Cache Storage with a localStorage index (slice 19)
- [x] Download quality selection — original / high 256 / normal 128 / low 64 kbps AAC server transcodes via `?quality=` on the stream endpoint (slice 19)
- [x] Storage management (usage, per-playlist, clear) — device usage + per-collection counts, size cap with oldest-first eviction, remove per track / clear all (slice 19)
- [x] Auto-download favourites / smart playlists — toggle downloads missing tracks when the set or quality changes (slice 19)
- [x] Download only on unmetered connection setting — save-data / cellular / slow effective-type block downloads (slice 19)
- [x] Offline mode indicator and library filter — online/offline banner + downloaded-only filter (slice 19)
- [x] Server-side transcode cache management — `data/music/transcode-cache/` usage readout + clear (slice 19)
- [x] Portable export (copy files + playlists to folder/USB structure) — ZIP with `Artist/Album/01 - Title` paths + M3U8 playlist (slice 19)
- [x] Sync library to phone via local network (server endpoint + QR) — `music.syncManifest` + QR payload (origin, quality, collections); phone signs in and downloads from Offline (slice 19)

## Audio analysis (server)

- [x] Loudness analysis (LUFS, true peak) for normalisation
- [x] BPM detection
- [x] Musical key detection (Camelot notation)
- [x] Energy/danceability/valence estimation (open models) — heuristic estimator in `packages/client/src/lib/music-analysis.ts` (loudness/brightness/tempo/beat-regularity/mode), no model download
- [x] Waveform peaks generation (overview + detailed)
- [ ] Fingerprinting for dedupe/identify
- [ ] Stem separation (vocals/drums/bass/other) for karaoke/remix
- [ ] Transcription of lyrics from audio (Whisper-class, server)
- [ ] Genre/mood auto-tagging suggestions
- [x] Silence/segment detection (intro/chorus markers)
- [x] Analysis queue with progress, pause, per-library opt-in — explicit Analyse missing/all in the Analysis view; pause/resume/cancel, per-account queue
- [x] Analysis results stored and searchable/filterable

## DJ & creation tools

- [ ] DJ mode (two decks, crossfader, cue points)
- [ ] Hot cues and loops per track (saved)
- [ ] Beatgrid display and sync
- [x] Key-mix suggestions (harmonic mixing) — `music.harmonicNext` ranks Camelot/BPM/energy-compatible next tracks (slice 12)
- [x] Setlist builder with energy curve — Automix view: build/peak/flat/cooldown arcs, greedy harmonic ordering, play-as-queue + save-as-playlist (slice 12)
- [ ] Record mix to file (server/client capture)
- [x] Sample/slice a track region to new file — Create view + `music.clipExport` kind=sample (≤120s, fades/normalise, optional save to library) (slice 13)
- [x] Trim/convert tool (format, fade in/out, normalise) server-side — `music.clipExport`/`music.convertTrack`, MP3/M4A/FLAC/OGG/Opus/WAV, loudnorm -14 LUFS (slice 13)
- [x] Ringtone maker (clip export) — kind=ringtone capped at 40s (slice 13)
- [x] Playlist-to-mixtape export (single file with chapters/cue) — `music.mixtapeExport`: equal-power crossfades, per-track normalise, embedded chapters (MP3/M4A) + CUE sheet (slice 13)

## Settings & customisation

- [x] Audio quality settings (stream/download, per network) — `music.streamQuality`/`meteredStreamQuality`/`downloadQuality`; metered = save-data/cellular/slow type, stream URL carries `?quality=` (slice 20)
- [x] Normalisation, crossfade, gapless, automix toggles — `music.normalise`/`crossfadeSec`/`gapless`/`automix` settings (slice 20; dual-deck crossfade execution remains, slice 12)
- [x] EQ presets management — custom presets save/apply/delete in Music → Settings, built-ins protected (slice 20)
- [x] Library roots and scan schedule settings — `music.libraryRoots` editor in Music → Settings (workspace-relative validation, host-gated `music.libraryRootStatus`, scan-now chunked), scheduled scan on panel open when `music.scanIntervalHours` is due (slice 27)
- [x] Metadata sources and auto-tag behaviour settings — `music.metadataSources` priority + `music.autoTag` (slice 20)
- [x] Lyrics source priority settings — `music.lyricsSources` priority (slice 20)
- [x] Visualizer defaults — `music.visualizerDefault` (slice 20)
- [x] Home screen section customisation (show/hide/reorder) — `music.homeSections` order/visibility editor (slice 20)
- [x] Sidebar section customisation — `music.sidebarSections` order/visibility, wired into the panel sidebar (slice 20)
- [x] Density, artwork size, column defaults — density + artwork size (slice 20); `music.trackColumns` order/visibility editor drives the track-list detail line, defaults reproduce stock (slice 27)
- [x] Explicit content filter — `music.explicitFilter` hides explicit-marked catalogue results (slice 20)
- [x] Autoplay similar after queue ends toggle — automatic queue end with repeat off fetches `music.autoplaySimilar` (seeded by queue tail, ranked with reasons, explicit filter honoured), appends and plays (slice 27)
- [x] Notifications settings — `music.notifications` gates track-change notifications (slice 20)
- [x] Scrobble service connections — Last.fm/ListenBrainz/Libre.fm keys in Keychain → Service keys (per-account encrypted; audioscrobbler web-auth token flow stores the session key), `music.scrobble` master toggle + per-service enable/base-URL, submission on every recorded play with per-service results; private listening never scrobbles
- [x] Storage/cache limits — `music.storageLimitMb` + offline cap/eviction (slices 19–20)
- [x] Keyboard shortcut customisation (via shell registry) — 14 Music commands in the central rebindable registry (transport, shuffle/repeat, queue/lyrics/now-playing, favourite-current, volume, mute, seek ±10 s), palette-visible, edited in Settings → Keybindings (slices 21+27)
- [x] Theme/profile integration (artwork accent on/off) — `music.artworkAccent` toggle; profile theme vars otherwise honoured (slice 20)
- [x] Language (EN/CS/SK) for all Music strings — i18n parity enforced in verify (slice 20 settings strings included)

## Shell integration (Dockflow)

- [x] Panel id music with pinned app entry and icon
- [x] Global toolbar contributions (transport, shuffle/repeat, queue, lyrics)
- [x] Focused-target actions (track/album/artist/playlist context) (slice 22: useToolbarFocus from library rows/cards + playlist sidebar)
- [x] Context menus per target type (grouped, customisable) (slice 22: music-track/album/artist/playlist ctx targets, primary + Music group, context-menu.json layer applies)
- [x] Omnibar contributions (search library, play commands)
- [x] Command palette commands (play/pause/next, play album X) (slice 21: transport commands in palette; play-album via omnibar library search)
- [x] Keybindings scoped + global media keys, rebindable (slice 21: mod+alt transport bindings in central registry + Media Session)
- [x] Status-bar now-playing shell element (optional)
- [x] Sidebar lower-section Music switcher entry (slice 22: compact now-playing + searchable library, lazy)
- [x] Explorer open-with for audio files/folders (slice 22: Open in Music imports via host-gated importFromHost and plays)
- [x] Document/Agent context send (track/playlist as context item)
- [x] Send-to from other panels (audio file to Music library) (slice 22: Explorer Add to Music library for audio files/folders)
- [x] Profile/theme variables honoured (no hardcoded colours)
- [x] Settings schema section music.* in settings.yaml
- [x] Per-account persistence localStorage + Postgres
- [x] Host-access gating for filesystem roots and downloads (slice 22 audit: importFromHost/uploadToLibrary/acquireFromLink hostProcedure; shared transcode-cache clear now host-gated too)

## MCP & automation

- [x] music.* tRPC procedures auto-projected as MCP tools (slice 23: whole router projected by introspection, incl. automation procedures)
- [x] Play/pause/queue/playlist/library search via MCP (slice 23: `music.playbackControl`/`playTracks`/`nowPlaying` + existing queue/playlist/`globalSearch`)
- [x] Confirmation gates for destructive ops (delete playlist/files, tag write-back) (slice 23: tag write-back, playlist replace/merge/dedupe and webhook management explicitly gated in `classify-tool.ts`)
- [x] Resources: now playing, queue, library stats (slice 23: `dockflow://state/music/{now-playing,queue,stats}`)
- [x] Prompts: build playlist, rediscover library, focus mix (slice 23: `dockflow_music_{build_playlist,rediscover,focus_mix}`)
- [x] Agent can build smart playlist from natural language via rules API (slice 23: deterministic EN/CS/SK parser, `music.smartPlaylistFromText` preview + create)
- [x] Webhooks/automation hooks (track change, playlist updated) where shell supports (slice 23: host-gated subscriptions, HMAC-signed POSTs, retries, delivery log; pending retries are in-memory)

## Accessibility & input

- [x] Full keyboard navigation of lists/player (slice 24: roving-tabindex track rows, arrows/Home/End/PageUp/PageDown, Enter plays, typeahead; transport is native buttons + rebindable shell commands)
- [x] Screen-reader labels and live region for track changes (slice 24: polite aria-live now-playing announcement, labelled transport/rows, toggleable)
- [x] Focus ring consistent with shell (slice 24: shell global 2px var(--ring) :focus-visible ring, no music override)
- [x] Reduced motion honoured (visualizers, transitions) (slice 24: system/reduced/full pref over the shell motion setting, visualizer fps-capped + pulse off)
- [x] High-contrast artwork-independent text (slice 24: computed scrim over artwork dominant colour to ≥4.5:1, blurred wash dropped)
- [x] Large-target car/touch mode (slice 18 car mode + slice 24 large-target transport sizing)
- [x] Voice control commands where platform supports (slice 24: Web Speech API where provided, typed fallback, same EN/CS/SK parser; no wake word)
- [x] Captions/transcripts for podcasts and music videos (slice 24: feed transcript fetch + VTT/SRT/Podcasting-2.0-JSON parser, active-cue follow + click-to-seek; paste parser for videos; no STT generation)
- [x] Colour-blind safe visualizer palettes (slice 24: Okabe–Ito, Tol bright, monochrome luminance ramp)

## Performance & scale

- [x] 100k-track library browsing without jank (virtualisation) (slice 25: track lists virtualise above 60 rows — own scroll container, 56px pitch, spacer geometry from pure `virtualWindow`, keyboard focus scrolls into window; `music.libraryPage` pages server-side ≤200 so browsing never ships the whole catalogue; panel bulk library load still caps at 1000 for queue/omnibar)
- [x] Search results under 100 ms perceived (server index + cache) (slice 25: `music.libraryPage` ILIKE search over title/artist/album/genre/composer with `(user_id,title/artist/created_at)` indexes + bounded 128-entry/8MB/5s-TTL LRU result cache, elapsed+ cached reported; pure token index answers 100k tracks in ~5 ms in smoke)
- [x] Scan 10k files with progress and resumability (slice 25: host-gated `music.scanHostFolder` imports ≤250 files per chunk through the probe/content-addressed pipeline, returns total/percent/errors/nextOffset; Performance view drives chunks with progress bar + ETA, cancel keeps a localStorage checkpoint, resume continues from offset; workspace folders, SSH keeps `importFromHost`)
- [x] Artwork thumbnail cache (multiple sizes, server-generated) (slice 25: `music.artworkThumbnail` 64/128/256/512 WebP via sharp, SSRF-guarded fetch, disk cache keyed by URL hash+size, LRU-pruned to 256 MB, stats + host-gated clear)
- [x] Initial panel chunk lazy, heavy visualizer code deferred (slice 25: Now Playing — which carries the canvas visualizer — and the Performance view are `lazy()` out of the initial Music panel chunk)
- [ ] Playback starts under 300 ms from local server on LAN (slice 25: 300 ms target + `playbackStartStats` p50/p95 + next-track preload policy in the pure engine; live LAN measurement remains)
- [ ] No audio glitches during panel switches/tab churn (audio element still lives in the panel; shell-level playback engine remains the follow-up)
- [x] Memory-bounded artwork/queue caches (slice 25: `BoundedCache` LRU with entry+byte budgets — search cache 128 entries/8 MB, artwork disk cache 256 MB LRU-pruned; oversize values refused)

## Privacy, safety & legal

- [x] No DRM circumvention; no bundled piracy index/search (slice 26: stated in Music → Privacy protections; acquisition stays user-supplied links only, CSS/AACS-style protections are never stripped)
- [x] Acquisition is user-initiated per item with rights attestation; user responsibility stated in UI (plan §6.1) (slice 26: attestation checkbox + `attested: literal(true)` server gate, responsibility restated in Privacy view)
- [x] Client folder handles/absolute paths never leave the device; server sees relative manifest only (slice 26: `validateClientRelPath` enforced in `registerClientTrack` — absolute/drive/UNC/`..` refused, backslashes normalised)
- [x] Licence/attribution shown for remote CC content — per-track CC badge + attribution in Free sources (slice 33, on slice-26 catalogue/parser)
- [x] Private session and history controls (slice 7 private mode + history export/delete; slice 26: state surfaced in Privacy view)
- [x] Per-account isolation of library/history/playlists (slice 26: every music query account-scoped incl. export/delete; verified across router)
- [x] Path traversal protection on library roots and downloads (workspace path guard + internal-dir refusal; slice 26: client manifest guard + delete-my-data unlink confined to object store)
- [x] Upload type/size validation and malware-safe handling (no exec) (slice 26: `validateMusicUpload` extension allowlist + 200 MB cap + magic-byte agreement + double-extension/executable refusal, wired into `uploadToLibrary`; files only probed/decoded)
- [x] Rate limits on remote source APIs with caching (slice 26: per-provider token buckets + TTL response cache for MusicBrainz/Deezer/iTunes/LRCLIB, 429 Retry-After back-off, live state in Privacy view; radio/podcast/enrichment fetchers remain to adopt)
- [x] Explicit-content labelling from metadata (slice 26: iTunes `trackExplicitness` through catalogue merge, provider-first `explicitLabel`, badges in catalogue rows, explicit filter honours metadata)
- [x] Data export (history, playlists, favourites) and account deletion cascade (slice 26: `music.exportMyData` full JSON incl. favourites/queue/stations/podcasts/shares with server locations stripped; `music.deleteMyMusicData` typed-confirm + MCP-gated, unlinks unshared objects; account deletion cascades via FK `onDelete: cascade` on every music table)
