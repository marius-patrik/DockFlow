# Music app — umbrella contract (Spotify + Apple Music parity, personal files) <!-- req:music-app-0001 -->

Status: implemented in slices; this file is the umbrella module <!-- req:music-app-0002 -->
contract code links to. Parity state and open clauses live in the
owning checklist [music.md](music.md) (measured 362/488 checked,
126 open at conversion; parity deferred behind the client-working
freeze). Slice contracts with their own files are not repeated here:
[music-accessibility.md](music-accessibility.md),
[music-acquisition.md](music-acquisition.md),
[music-browsing-depth.md](music-browsing-depth.md),
[music-catalogue-depth.md](music-catalogue-depth.md),
[music-dynamic-mixes.md](music-dynamic-mixes.md),
[music-formats.md](music-formats.md),
[music-library-health.md](music-library-health.md),
[music-library-sources.md](music-library-sources.md),
[music-lyrics-depth.md](music-lyrics-depth.md),
[music-mcp-automation.md](music-mcp-automation.md),
[music-metadata-depth.md](music-metadata-depth.md),
[music-performance.md](music-performance.md),
[music-playback-engine.md](music-playback-engine.md),
[music-playlist-depth.md](music-playlist-depth.md),
[music-podcast-depth.md](music-podcast-depth.md),
[music-privacy.md](music-privacy.md),
[music-remote-sources.md](music-remote-sources.md),
[music-residency.md](music-residency.md),
[music-residency-depth.md](music-residency-depth.md),
[music-settings-depth.md](music-settings-depth.md).
Where this umbrella and a slice file differ, the slice file is the
exact contract for its module.

## Goal and boundary <!-- req:music-app-0003 -->

A Dockflow panel that is a full music player at Spotify + Apple <!-- req:music-app-0004 -->
Music parity and beyond, built only on OSS/free components: a
library that lives on the client device, in the server DB/storage,
or both at once (one logical library over every copy), full
catalogue search for any song (MusicBrainz/Discogs/Deezer/iTunes
metadata, LRCLIB lyrics), streaming/downloading from free
providers, user-pasted magnet/YouTube-link acquisition, rich
metadata, playlists (manual, smart, collaborative), queue, synced
lyrics, visualizers, podcasts/audiobooks, internet radio, legal
free/CC remote catalogues (Jamendo, Internet Archive, Audius), the
user's own servers (Subsonic/Navidrome, Jellyfin, WebDAV, S3 —
config-validated, see [music-library-sources.md](music-library-sources.md)),
stats, device handoff, offline downloads, DJ tools, and server-side
audio analysis (loudness, BPM, key). No commercial catalogue and no
DRM circumvention — parity is in features and polish, not in
licensed content.

Chosen stack, as built: raw WebAudio + `<audio>` elements (no <!-- req:music-app-0005 -->
Howler/Tone), system ffmpeg/ffprobe subprocesses for probe,
transcode, loudness and waveform, hand-written MusicBrainz/Deezer/
iTunes/LRCLIB/Discogs/Jamendo/Archive/Audius/Radio Browser REST
clients (no SDK lock-in, server-side caching and rate limits),
Postgres for catalogue/search, yt-dlp for user-pasted-link
download, aria2 for magnet acquisition with seeding off. Per-user
service keys (e.g. AcoustID) live in Keychain → Service keys,
encrypted per account, with env fallback; `.env` holds server
secrets only.

## Panel + shell contract <!-- req:music-app-0006 -->

- Panel id `music`; pinned app entry, icon, i18n EN/CS/SK, MCP panel <!-- req:music-app-0007 -->
  catalogue entry, heavy-panel prefetch policy (visualizer and
  Performance code lazy, out of the initial panel chunk).
- In-panel sidebar sections (customisable order/visibility): <!-- req:music-app-0008 -->
  Library, Playlists, Radio, Podcasts, Sources and the slice
  sections named in the slice contracts; album/artist/playlist/
  genre/composer pages drill down from lists.
- No secondary header inside the panel: transport, shuffle/repeat, <!-- req:music-app-0009 -->
  queue, lyrics, devices and EQ live in the global titlebar toolbar
  via contributions; focused-target actions carry selection-scoped
  ops (play next, add to playlist, edit tags, …).
- Shell surfaces: now-playing snapshot store <!-- req:music-app-0010 -->
  (`packages/client/src/lib/music-shell.ts`) published by the panel,
  optional `music-status` shell element (any region, click opens
  Music, play/pause/next), sidebar lower-section Music view
  (compact now-playing transport + searchable library,
  `general.sidebarSection: music`), Media Session + media keys,
  track-change notifications (opt-in, hidden tab only).
- Context-menu target types: `music-track`, `music-album`, <!-- req:music-app-0011 -->
  `music-artist`, `music-playlist` (`music-*` ctx targets, primary
  play/play-next/queue + grouped favourite/metadata/send/remove),
  customisable through the context-menu layer. Future remainder
  (tracked in #1698): the `music-queue-item`, `music-station` and
  `music-episode` target types with grouped, customisable actions,
  so queue rows, radio stations and podcast episodes carry their
  own context menus instead of falling back to track actions.
- Omnibar: diacritics-folded library suggestions play on select; <!-- req:music-app-0012 -->
  pause/next/shuffle verbs EN/CS/SK; submit falls back to catalogue
  search. Command palette: transport + rebindable Music commands
  (14 keybindings incl. favourite-current, volume, mute, seek ±10 s;
  shell registry, palette-visible, Settings → Keybindings edits).
- Explorer integration: open-with + send-to for audio files/folders <!-- req:music-app-0013 -->
  (Open in Music imports through host-gated `music.importFromHost`
  and plays via a pending playback request that drains when the
  panel mounts; Add to Music library imports only); context-bus
  send-track-to-chat carries the queue as a text item. Audio-only
  extensions are shared with the Video panel (both in "Open
  with"); which panel is the routing-table default for audio-only
  files is the open maintainer decision tracked in #289, stated
  in [video-player.md](video-player.md).
- Persistence: library catalogue/queue/playlists/history in <!-- req:music-app-0014 -->
  Postgres per account + localStorage mirror ("data everywhere");
  audio bytes live wherever their source lives. Queue and playback
  position survive reload.

## Data model (server-authoritative, as built) <!-- req:music-app-0015 -->

Per-account Postgres tables (`packages/client/src/db/tables/music-*.ts`): <!-- req:music-app-0016 -->
`music_tracks`, `music_playlists`, `music_playlist_items`,
`music_queue`, `music_history`, `music_acquisitions`,
`music_stations`, `music_podcasts`, `music_podcast_episodes`,
`music_podcast_bookmarks`, and the social tables
(`music_social_profiles`, `music_shares`, `music_share_likes`,
`music_share_comments`, `music_follows`, `music_blocks`,
`music_reports`).

Rules: <!-- req:music-app-0017 -->

- A track is one logical recording; its copies are locations <!-- req:music-app-0018 -->
  ([music-residency.md](music-residency.md)): the primary copy is
  the row itself (`residency` + `location` + `source`), additional
  copies persist in `external_refs` jsonb. Playlists/queue/history
  reference the logical track, never a copy, so adding a copy
  changes nothing user-visible. CUE-sheet albums parse to virtual
  tracks ([music-formats.md](music-formats.md)).
- The playback resolver picks the best available location per play <!-- req:music-app-0019 -->
  with scored reasons (same-device client copy → server original →
  remote stream → owner-device relay → YouTube embed; availability,
  preferred-copy, lossless and bitrate-cap rules in
  [music-residency.md](music-residency.md)).
- Metadata overrides live in the DB (`extended_metadata` / <!-- req:music-app-0020 -->
  `file_metadata`, [music-metadata-depth.md](music-metadata-depth.md));
  tag write-back to files is an explicit, host-gated,
  confirmation-gated, copy-on-write, undoable operation — scanning
  never mutates files, and shared objects are never mutated.
- Server-resident audio bytes live in a content-addressed object <!-- req:music-app-0021 -->
  store (`data/music/objects/<hash>`, deduped by content hash);
  Postgres holds the catalogue/metadata. Artwork likewise, served
  same-origin with ownership checks, thumbnails 64/128/256/512.
- Remote catalogue items are references (source + id + licence), <!-- req:music-app-0022 -->
  resolved to stream URLs at play time; they join playlists and
  history like local tracks.
- `music.playlists` is a keyset page on `(created_at, id)` (trashed <!-- req:music-app-0023 -->
  excluded, smart track ids resolved per page); library search
  pages through `music.libraryPage` (keyset, ≤200/page) — see
  [music-performance.md](music-performance.md).

## Residency: client device ⇄ server DB <!-- req:music-app-0024 -->

Both residencies are equal, mixable per source and per track. One <!-- req:music-app-0025 -->
library UI over all of them; every track/album shows where its
copies live (device / server / remote badges).

**Client-device library** — files stay on the user's device: <!-- req:music-app-0026 -->
File System Access folder source with IndexedDB-persisted handles
and one-click permission re-grant, `webkitdirectory` fallback,
relative-manifest sync (absolute paths and handles never leave the
device), missing-marking instead of deletion, local object-URL
playback through the same audio graph. Exact contract:
[music-residency-depth.md](music-residency-depth.md). The upload
and manifest gates are [music-privacy.md](music-privacy.md).

**Server DB/storage library**: browser upload (validated), <!-- req:music-app-0027 -->
Explorer send-to, acquisition pipeline, server folder roots
(host-gated, [music-settings-depth.md](music-settings-depth.md)),
chunked resumable host-folder scan
([music-performance.md](music-performance.md)). Bytes in the
content-addressed object store; catalogue in Postgres; range
streaming + transcode profiles (`?profile=`, `?quality=`) to every
signed-in device; per-account quota + usage; backup/restore covers
the catalogue with paths stripped
([music-library-health.md](music-library-health.md)).

**Unified source abstraction**: `SOURCE_CAPABILITIES` descriptors <!-- req:music-app-0028 -->
(`scan`, `openRange`, `watch`, `writeTags`, `deleteCopy`, `relay`)
plus the source-kind catalogue with required config fields and
honest status ([music-library-sources.md](music-library-sources.md),
[music-residency.md](music-residency.md)). Scan, match, enrich,
dedupe, playlist and MCP surfaces only ever see the abstraction.

**Migration** between residencies is a validated copy/move plan <!-- req:music-app-0029 -->
(quota, device-online, hash-verify steps, only-copy confirmation
gate) in [music-residency-depth.md](music-residency-depth.md).

Future remainder (tracked in #1693): an OPFS in-browser library <!-- req:music-app-0030 -->
store — the Firefox/Safari fallback where File System Access
handles are unavailable (`webkitdirectory`/drag-and-drop import
into OPFS instead of session-only files or upload-to-server), and
downloaded files + artwork in Cache Storage/OPFS as the offline
cache, evicted by quota with the server remaining authoritative
for the catalogue. Until it lands, client-device persistence in
those browsers is session-only and the checklist box in
[music.md](music.md) stays annotated "OPFS persistence remains".

## Server processing split <!-- req:music-app-0031 -->

Server (authoritative, heavy): library scan, tag parse + write, <!-- req:music-app-0032 -->
artwork extract/thumbnail; transcoding (ffmpeg quality profiles,
exotic-format decode, radio recording, mixtape/ringtone/clip
export); analysis (loudness EBU R128, BPM, key, waveform peaks);
enrichment fetches (MusicBrainz, Cover Art Archive, LRCLIB, Radio
Browser, Jamendo, Internet Archive) cached, rate-limited,
attributed — no client-direct third-party calls; search, smart
playlist evaluation, recommendation/stats computation; stream
serving (range requests, transcode-on-demand with cache); catalogue
search/matching and acquisition jobs into quarantine staging, then
import; client-source manifest diffing.

Client (frontend only): rendering lists/pages/player/lyrics/ <!-- req:music-app-0033 -->
visualizers; audio rendering (decode + WebAudio graph: EQ,
loudness gain, analyser taps); optimistic queue/playlist/favourite
edits reconciled on server revision; offline cache in Cache
Storage/OPFS (OPFS store is the #1693 future remainder above);
custodian of client-resident bytes (handles, manifest,
local playback). The client never computes catalogue metadata
authoritatively.

Latency tiers: tier 0 instant client (transport, seek within <!-- req:music-app-0034 -->
buffer, volume, EQ); tier 1 <300 ms LAN (play start from a
client-device file or server range stream, queue edits, search,
cached catalogue search); tier 2 seconds async jobs (scan,
transcode, analysis, enrichment) with progress and cancel.

## Playback contract <!-- req:music-app-0035 -->

- WebAudio graph: media → EQ(10) → bass → treble → panner → <!-- req:music-app-0036 -->
  compressor → gain → analyser → destination
  ([music-playback-engine.md](music-playback-engine.md)); 10-band EQ
  32 Hz–16 kHz with presets + custom sliders, speed 0.5–3× with
  pitch preservation, A-B loop, sleep timer, buffering indicator,
  bounded error-recovery (retry with backoff, then skip with a
  stated reason), next-track preload under an explicit budget
  ([music-performance.md](music-performance.md)).
- Source resolution per play follows the residency resolver; the <!-- req:music-app-0037 -->
  deck graph is identical for every residency, only the byte source
  differs. Server locations stream `GET /api/music/stream/:id`
  with Range (original when browser-playable, ffmpeg transcode
  otherwise, cached); free-provider locations stream with
  attribution + licence shown; YouTube locations play through the
  official embed. Signed, session-scoped, host-access aware; no path
  leakage.
- Queue is persisted per account (`music_queue` item snapshots, <!-- req:music-app-0038 -->
  context label, shuffle/repeat, debounced write-back); device
  handoff transfers queue + extrapolated position + volume
  (slice 18 below).
- Errors are visible, never silent stalls: corrupt file skips with <!-- req:music-app-0039 -->
  a surface, stream stall retries, unavailable copies explain
  themselves.

## API surface <!-- req:music-app-0040 -->

tRPC router `music` (`packages/server/src/music.ts` plus the <!-- req:music-app-0041 -->
`packages/server/src/music-*.ts` and `packages/server/src/music/`
procedure modules), session-gated and owner-scoped; every procedure
auto-projects as an MCP tool with the same permissions and
confirmation gates. Destructive/secret ops (delete-my-data, tag
write-back, artwork set, webhook management, playlist
replace/merge/dedupe) are confirmation-gated; filesystem roots,
downloads, acquisition and shared-cache clearing are host-gated.
MCP resources `dockflow://state/music/{now-playing,queue,stats}`
and prompts `dockflow_music_{build_playlist,rediscover,focus_mix}`
([music-mcp-automation.md](music-mcp-automation.md)). Binary audio
travels over HTTP range routes, not tRPC.

## Remote sources & legality boundary <!-- req:music-app-0042 -->

- Allowed: user's files (client-device or server-resident); user's <!-- req:music-app-0043 -->
  own servers (Subsonic/Navidrome, Jellyfin, WebDAV, S3, SMB/NFS
  mounts — config-validated); CC/free catalogues with licence
  display (Jamendo, Internet Archive, Free Music Archive, Audius);
  internet radio streams; podcast RSS; metadata APIs (MusicBrainz,
  Discogs, Deezer, iTunes Search, Cover Art Archive, LRCLIB, Radio
  Browser).
- Catalogue search covers any song at metadata level; audio itself <!-- req:music-app-0044 -->
  comes only from the user's library, free/CC providers, or
  user-initiated acquisition. A catalogue hit with no playable
  source offers exactly the resolved hit actions
  ([music-catalogue-depth.md](music-catalogue-depth.md)).
- Never: DRM circumvention, credential sharing for streaming <!-- req:music-app-0045 -->
  services, bundled piracy indexes/search, bulk catalogue ripping.
- Key/licence gates are preserved in substance in the slice <!-- req:music-app-0046 -->
  contracts: Discogs `DISCOGS_TOKEN` and Jamendo
  `JAMENDO_CLIENT_ID` report honest needs-key and never fake
  results; free-provider download eligibility is re-verified
  server-side from source metadata; acquisition requires the rights
  attestation with seeding always off; CC display only where a
  licence is declared.
- CZ/SK artists are first-class: diacritics-insensitive search <!-- req:music-app-0047 -->
  (folded + exact ranking), alias/feat. handling, merged
  MusicBrainz + Discogs + Deezer + iTunes results, LRCLIB lyrics.

### Acquisition pipeline <!-- req:music-app-0048 -->

Classify + attest (host-access, per-item, timestamp stored) → <!-- req:music-app-0049 -->
download to quarantine staging (aria2 magnet `--seed-time=0`,
yt-dlp bestaudio 200M cap, direct HTTP via shared upstream fetch;
size caps, quota, timeouts) → probe + sanitise (ffprobe validation,
archive path-traversal/zip-bomb guards, nothing executes) → match
(hash/fingerprint dedupe, MusicBrainz, scored YouTube candidates
with low-confidence confirmation) → enrich (tags, artwork, lyrics,
ReplayGain) → import to the chosen residency, job history retained.
Exact engine/gate contract: [music-acquisition.md](music-acquisition.md).

## Implemented slice inventory (contracts without their own file) <!-- req:music-app-0050 -->

- **Slice 1 — library + playback core**: panel `music`, `music.*` <!-- req:music-app-0051 -->
  auto-MCP, tables `music_tracks`/`music_playlists`/
  `music_acquisitions`, server objects in `data/music/objects` +
  range stream `/api/music/stream/:id`, client-device registration +
  local playback, catalogue search/lyrics/YouTube match, acquisition
  magnet/YouTube/HTTP with rights attestation.
- **Slice 2 — queue/playlists**: persisted `music_queue`, queue view <!-- req:music-app-0052 -->
  (play-next/append, drag+button reorder, jump, remove, clear,
  shuffle-in-place, dedupe, total duration, save-as-playlist),
  playlists sidebar + detail, transport in panel + titlebar toolbar,
  auto-advance on ended.
- **Slice 3 — browsing/history**: songs/albums/artists/favourites/ <!-- req:music-app-0053 -->
  recent views, diacritics-insensitive search + sort, album/artist
  grouping with play-context, `music_history` +
  `recordPlay`/`history`/`statistics`/`exportLibrary`/
  `exportPlaylist`, M3U8/CSV/JSON export, Media Session, synced LRC
  lyrics with click-to-seek. Pure logic
  `packages/client/src/lib/music-library.ts`.
- **Slice 4 — playback controls**: WebAudio 10-band EQ, speed, <!-- req:music-app-0054 -->
  volume/mute, seek −10 s/+30 s, A-B loop, sleep timer, buffering
  indicator, error-skip recovery, next-track preload; prefs persist
  in localStorage. Pure logic
  `packages/client/src/lib/music-playback.ts`.
- **Slice 5 — smart playlists**: rule builder (field/operator/value, <!-- req:music-app-0055 -->
  all/any), live server evaluation (`kind`/`rules` on
  `music_playlists`, trackIds resolved on read), limit by
  most/least recent, most played, day-seeded random, templates,
  preview count, static snapshot, edit rules;
  `music.createSmartPlaylist/updateSmartPlaylistRules/
  previewSmartPlaylist/smartPlaylistTemplates/snapshotSmartPlaylist`.
  Pure logic `packages/client/src/lib/music-smart-playlist.ts`.
- **Slice 6 — metadata core**: album-artist/composer/genre/year/ <!-- req:music-app-0056 -->
  track/disc/rating/BPM/musical-key columns, ffprobe tag extraction
  + filename-pattern fallback on import, single + batch tag editor, <!-- req:music-app-0057 -->
  Genres/Composers/Years views, metadata search/sort/statistics/ <!-- req:music-app-0058 -->
  export, smart-playlist metadata fields;
  `music.updateTrackMetadata`/`music.metadataFacets`. Pure logic
  `packages/client/src/lib/music-metadata.ts`. Depth:
  [music-metadata-depth.md](music-metadata-depth.md).
- **Slice 7 — stats + history**: period dashboard (7/30/90/365 days, <!-- req:music-app-0059 -->
  all time), top tracks/artists/albums/genres, listening-clock
  heatmap, streaks, milestones, taste profile, searchable history
  with CSV/JSON export, delete-history, private listening mode;
  `music.statistics`, `music.history`, `music.exportHistory`,
  `music.deleteHistory`. Pure logic
  `packages/client/src/lib/music-stats.ts`.
- **Slice 8 — internet radio**: Radio Browser search/browse <!-- req:music-app-0060 -->
  (server-side, hidebroken, click-ordered, deduped), custom station
  URLs with PLS/M3U resolution, `music_stations`, favourites +
  recently played, same-origin SSRF-guarded stream proxy (HLS
  direct), ICY now-playing polled server-side;
  `music.radioStations/radioSearch/radioAddStation/
  radioToggleFavourite/radioRemoveStation/radioRecordPlay/
  radioNowPlaying`. Pure logic
  `packages/client/src/lib/music-radio.ts`.
- **Slice 9 — podcasts**: subscribe by RSS/Atom or Apple directory, <!-- req:music-app-0061 -->
  episode sync (guid dedupe), resume + played state, timestamped
  bookmarks, OPML import/export, same-origin episode proxy with
  Range forwarding; `music.podcast*`, tables `music_podcasts`/
  `music_podcast_episodes`/`music_podcast_bookmarks`. Pure logic
  `packages/client/src/lib/music-podcast.ts`. Depth:
  [music-podcast-depth.md](music-podcast-depth.md).
- **Slice 10 — Now Playing + visualizers**: full Now Playing view <!-- req:music-app-0062 -->
  (artwork, blurred backdrop, palette theme, transport/favourite/
  add-to-playlist/go-to-artist-album/queue/fullscreen), canvas
  visualizers on an AnalyserNode tap (spectrum, waveform,
  oscilloscope, aurora, ambient wash; presets, fps cap, FFT size,
  reduced-motion caps), server waveform overview (`music.waveform`,
  ffmpeg mono-8 kHz peaks, cached, owned server-resident tracks),
  synced lyrics with per-track offset, opt-in notifications. Pure
  logic `packages/client/src/lib/music-visualizer.ts`.
- **Slice 11 — server audio analysis**: loudness via ffmpeg <!-- req:music-app-0063 -->
  loudnorm (integrated LUFS, true peak, LRA, peak-capped gain), BPM
  (onset-envelope autocorrelation), key + Camelot (chromagram +
  Krumhansl), energy/danceability/valence estimation, silence
  segments + intro/outro + section markers; stored on the track
  (filterable columns + full `analysis` JSON), smart-playlist
  analysis fields, per-account analysis queue (progress/pause/
  resume/cancel, explicit opt-in), Analysis panel view;
  `music.analyzeTrack/analyzeLibrary/analysisQueue/
  analysisQueueControl/analysisOverview`. Pure logic
  `packages/client/src/lib/music-analysis.ts`.
- **Slice 12 — automix**: transition scoring over slice-11 analysis <!-- req:music-app-0064 -->
  (Camelot relation, BPM half/double-time folding, energy-arc fit,
  loudness step), crossfade plan per pair, greedy set ordering with
  artist spacing and energy arcs, harmonic-next candidates,
  deterministic seeded smart shuffle; `music.automixPlan/
  harmonicNext/automixSavePlaylist`. Pure logic
  `packages/client/src/lib/music-automix.ts`.
- **Slice 13 — creation tools**: server ffmpeg trim/convert <!-- req:music-app-0065 -->
  (MP3/M4A/FLAC/OGG/Opus/WAV, bitrate, fades, loudnorm to −14 LUFS),
  sample (≤120 s) and ringtone (≤40 s) clips with optional
  save-back, playlist-to-mixtape export (equal-power crossfades,
  per-track normalise, embedded chapters + CUE sheet,
  non-server-resident tracks skipped and reported);
  `music.clipExport/convertTrack/mixtapeExport`. Pure logic
  `packages/client/src/lib/music-creation.ts`.
- **Slice 14 — playlist import/export + tools**: import <!-- req:music-app-0066 -->
  M3U/M3U8/PLS/XSPF, Spotify/Apple CSV/TSV + JSON + plain-text
  tracklists, iTunes/Music library XML; matching by ISRC, file
  location, or normalised artist+title with album/duration
  agreement, previewed as confidence + unmatched report before
  import creates playlists from matched tracks only. Export
  M3U8/CSV/JSON/XSPF/PLS, merge, keep-first dedupe, permanent sort,
  playlist stats with artwork collage;
  `music.previewPlaylistImport/importPlaylistFile/
  exportPlaylistFile/mergePlaylists/dedupePlaylist/sortPlaylist/
  playlistStats`. Pure logic
  `packages/client/src/lib/music-playlist-io.ts` +
  `music-playlist-tools.ts`.
- **Slice 15 — global search + discovery**: typo-tolerant <!-- req:music-app-0067 -->
  diacritics-folded search across tracks/albums/artists/playlists
  with filters and facets, recent searches, browse home rows, local
  recommendation engine with per-track reasons, similar artists,
  artist top tracks, audio-feature neighbours;
  `music.globalSearch/home/recommendations/similarArtists/
  artistTopTracks/audioNeighbours`. Pure logic
  `packages/client/src/lib/music-discovery.ts`.
- **Slice 16 — enrichment**: artist pages with Wikipedia bio + <!-- req:music-app-0068 -->
  Wikidata/Commons image, MusicBrainz discography completeness +
  missing-album detection, follow-artist new-release alerts, related
  artists, album credits + booklet/liner images, release-variant
  grouping, explicit/clean badges, own-stats popularity;
  `music.enrichmentOverview/artistPage/followedNewReleases/
  albumCredits/releaseVariants/trackPopularity`, 1 h upstream cache
  + serialised MusicBrainz requests. Pure logic <!-- req:music-app-0069 -->
  `packages/client/src/lib/music-enrichment.ts`. <!-- req:music-app-0070 -->
- **Slice 17 — social & sharing**: per-surface privacy profile (all <!-- req:music-app-0071 -->
  default private), token share links with start-at timestamps,
  visibility, expiry and revocation, save-shared-to-library
  (metadata copy only, deduped), 1200×630 share-card PNGs, follows +
  activity feed, likes, comments, reports and blocks;
  `music.socialProfile/updateSocialProfile/socialDirectory/
  socialProfilePage/followAccount/blockAccount/createShare/
  myShares/revokeShare/resolveShare/likeShare/commentShare/
  deleteShareComment/reportShare/saveSharedToLibrary/shareCard/
  activityFeed`. Pure logic
  `packages/client/src/lib/music-social.ts`.
- **Slice 18 — devices & remote control**: per-account device <!-- req:music-app-0072 -->
  registry (in-memory; survives panel close, not API restart),
  4 s heartbeat with remote-command drain, Devices view with
  extrapolated now-playing position, remote transport + volume,
  rename/forget, large-target car mode, transfer with
  wireless-output latency compensation, labelled headphone output
  disappearing pauses playback; `music.deviceHeartbeat/devices/
  deviceCommand/transferPlayback/deviceForget`. Pure logic
  `packages/client/src/lib/music-devices.ts`.
- **Slice 19 — offline & downloads**: Offline view downloads <!-- req:music-app-0073 -->
  albums/artists/playlists/smart playlists/favourites into Cache
  Storage at original/high-256/normal-128/low-64 quality (AAC
  transcode tiers cached server-side, served by `?quality=`),
  storage summary, size cap with oldest-first eviction,
  auto-download favourites + smart playlists, unmetered-only gate,
  offline banner + downloaded-only filter, portable ZIP export
  (`Artist/Album/01 - Title` + M3U8), phone-sync manifest + QR;
  `music.offlineCollections/offlinePlan/offlineStorage/
  clearTranscodeCache/portableExport/syncManifest`. Pure logic
  `packages/client/src/lib/music-offline.ts`.
- **Slice 20 — settings & customisation**: canonical `music.*` <!-- req:music-app-0074 -->
  settings section synced per account (Settings → Music + Music →
  Settings view editing the same values): stream/download quality
  per network, normalisation/crossfade/gapless/automix/autoplay
  toggles, explicit filter, notifications gate, visualizer default,
  density/artwork size/accent, storage limit, scan interval,
  auto-tag, lyrics/metadata source priorities, sidebar + home
  section order/visibility, custom EQ presets, scrobble service
  config. Pure logic `packages/client/src/lib/music-settings.ts`.
  Depth: [music-settings-depth.md](music-settings-depth.md).
- **Slices 21–22 — shell integration**: now-playing snapshot store, <!-- req:music-app-0075 -->
  `music-status` shell element, rebindable transport commands,
  omnibar contribution, toolbar shuffle/repeat/lyrics +
  send-track-to-chat, focused-target toolbar/context actions,
  sidebar lower-section Music view, Explorer open-with/send-to,
  host-gating audit. Pure logic
  `packages/client/src/lib/music-shell.ts`.

## Honest limits <!-- req:music-app-0076 -->

The audio element lives in the panel: playback state and queue <!-- req:music-app-0077 -->
persist across panel close/reload, but shell-level playback
surviving panel unmount is not claimed. Device registry and
analysis queue state are in-memory/per-account as stated per slice.
Scrobble service config exists without a token submission flow
claim. Stem separation, projectM visualizers and commercial
catalogue access are not part of this contract; where a slice
surface is a plan/decision layer over an existing transport, its
slice file says so.
