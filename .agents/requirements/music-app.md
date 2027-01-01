# Music app — umbrella contract (Spotify + Apple Music parity, personal files) <!-- req:music-app-0001 -->

Status: implemented in slices; this file is the umbrella module <!-- req:music-app-0002 -->
contract code links to. Parity state and open clauses live in the
owning checklist [music.md](music.md) (measured 362/
 at conversion; parity deferred behind the client-working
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
  .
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
  . Depth:
  [music-metadata-depth.md](music-metadata-depth.md).
- **Slice 7 — stats + history**: period dashboard (7/30/90/365 days, <!-- req:music-app-0059 -->
  all time), top tracks/artists/albums/genres, listening-clock
  heatmap, streaks, milestones, taste profile, searchable history
  with CSV/JSON export, delete-history, private listening mode;
  `music.statistics`, `music.history`, `music.exportHistory`,
  `music.deleteHistory`. Pure logic
  `plugins/music/functions/music-stats.ts`.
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
  logic .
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
   +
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
  .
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
  .
- **Slice 20 — settings & customisation**: canonical `music.*` <!-- req:music-app-0074 -->
  settings section synced per account (Settings → Music + Music →
  Settings view editing the same values): stream/download quality
  per network, normalisation/crossfade/gapless/automix/autoplay
  toggles, explicit filter, notifications gate, visualizer default,
  density/artwork size/accent, storage limit, scan interval,
  auto-tag, lyrics/metadata source priorities, sidebar + home
  section order/visibility, custom EQ presets, scrobble service
  config. Pure logic .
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

## Preserved contract detail (former plan: music-app.md; disposition: preserved) <!-- req:music-app-0078 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-app-0079 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Plan + contract: Music app (Spotify + Apple Music parity, personal files) <!-- req:music-app-0080 -->

Status: slice 30 (library health) implemented 2026-12-27: <!-- req:music-app-0081 -->
duplicate groups (ISRC + folded artist/title/duration) with scored
keep-best resolve (favourite/rating merge, playlist rewrite, unshared
object cleanup), missing-server-object detection with orphan-object
relink suggestions, corrupt quarantine (zero-byte + deep ffprobe),
per-source usage against a user quota, versioned backup/restore
(paths stripped, merge restore with relink + playlist remap),
Library health sidebar section, EN/CS/SK, unit 9/9,
`.dev/scripts/music-library-health-smoke.ts` all pass (real ffprobe
corrupt/valid classification). 5 parity boxes flipped
(259 checked / 229 open). Contract
`.agents/requirements/music-library-health.md`. Slice 29 (metadata & artwork
depth) implemented 2026-12-27:
extended_metadata + file_metadata jsonb (db:push on merge),
ID3/Vorbis/MP4 tag mapping, split artists, embedded front/booklet
artwork extraction + folder/artist-image fallback on host import,
artwork endpoint, Metadata sidebar section (conflicts + refresh,
artwork replace/remove/embed, copy-on-write tag write-back,
MusicBrainz auto-tag, Cover Art Archive, genre tree rename/merge,
filename patterns, split rules), batch-editor extended fields,
undo on every metadata mutation, compilation/Various Artists
grouping, EN/CS/SK, unit 11/11, `.dev/scripts/music-metadata-depth-smoke.ts`
all pass (real ffmpeg MP3 ID3v2.3/v2.4/FLAC/M4A/Ogg/Opus tag
write/read-back + artwork embed/extract; WAV RIFF-INFO subset and
APE-container read remain annotated). 24 parity boxes flipped
(254 checked / 234 open). Contract
`.agents/requirements/music-metadata-depth.md`. Slice 28 (formats & codecs)
implemented 2026-12-27:
format catalogue with native/transcode/render/status routes,
stream endpoint auto-transcodes non-native formats (WMA/APE/DSD/
ALAC/AIFF/Musepack/WavPack/TTA) to Opus 256 and refuses
render/status formats plainly, 16 transcode profiles
(original + Opus/AAC/MP3 320–96) as cached downloads
(`?profile=&download=1`), ffprobe track format info with
hi-res/lossless/lossy badge + chapters, adaptive-quality
decision, CUE virtual-track parser, Formats sidebar section,
EN/CS/SK, unit 9/9, `.dev/scripts/music-formats-smoke.ts` all ok
(real ffmpeg transcode + chapter read). 17 parity boxes flipped
(230 checked / 258 open); MIDI/tracker render, TAK decode, CUE
import wiring, chapter click-to-seek remain. Contract
`.agents/requirements/music-formats.md`. Slice 27 (settings depth)

library-roots editor + host-gated `music.libraryRootStatus` + <!-- req:music-app-0082 -->
scan-now/scheduled chunked scans, `music.trackColumns`
order/visibility driving track-list detail lines, autoplay-similar
queue-end wiring (`music.autoplaySimilar` ranked with reasons),
14 rebindable Music keybindings. Pure
`plugins/music/functions/music-settings-depth.ts`, EN/CS/SK, unit 9/9,
`.dev/scripts/music-settings-depth-smoke.ts` all ok. 4 parity boxes
flipped (213 checked / 275 open); scrobble token flow remains
(keys). Contract `.agents/requirements/music-settings-depth.md`.
Slice 26 (privacy, safety & legal) implemented
2026-12-27: Privacy sidebar section (protections in force,
remote-source licence/attribution catalogue, live per-provider
rate-limit state, private-session state), upload gate
(extension allowlist + 200 MB cap + magic-byte agreement +
double-extension/executable refusal in `uploadToLibrary`),
client-manifest relative-path enforcement in
`registerClientTrack`, catalogue/lyrics fetches through
per-provider token buckets + TTL cache with 429 Retry-After
back-off, iTunes explicitness through catalogue merge with
provider-first labelling + row badges, full per-account JSON
export (`music.exportMyData`, locations stripped) and
typed-confirm MCP-gated `music.deleteMyMusicData` (rows in
FK-safe order + unshared server objects; account deletion
cascades via FKs). Pure `plugins/music/functions/music-privacy.ts`, EN/CS/SK
strings, unit tests 14/14, `.dev/scripts/music-privacy-smoke.ts`
all ok. 10 parity boxes flipped (209 checked / 279 open);
per-track CC badge remains with CC catalogue integration.
Contract `.agents/requirements/music-privacy.md`. Slice 25 (performance
& scale) implemented
2026-12-27: virtualised track lists above 60 rows (pure
`virtualWindow`, keyboard focus scrolls into window), server-paged
library search `music.libraryPage` (≤200/page, ILIKE + new
`(user_id,title/artist/created_at)` indexes, bounded 128-entry/8MB/
5s-TTL LRU result cache, elapsed/cached reported), sharp artwork
thumbnails 64–512 WebP in a 256 MB LRU-pruned disk cache
(stats + host-gated clear), chunked resumable host-folder scan
`music.scanHostFolder` (≤250/chunk, progress/ETA/cancel/resume
checkpoint in the new Performance section), Now Playing/visualizer
+ Performance lazy out of the initial panel chunk, preload policy + <!-- req:music-app-0083 -->
playback-start budget maths. Pure `plugins/music/functions/music-performance.ts`, <!-- req:music-app-0084 -->
EN/CS/SK strings, unit tests 12/12, `.dev/scripts/music-performance-
smoke.ts` all ok (100k search ~5 ms). 6 parity boxes flipped
(199 checked / 289 open). Contract `.agents/requirements/music-performance.md`.
Slice 24 (accessibility & input) implemented
2026-12-27: Accessibility sidebar section (announcements,
large targets, high-contrast computed-scrim Now Playing,
Okabe–Ito/Tol-bright/monochrome visualizer palettes,
system/reduced/full motion, captions toggle), roving-tabindex
keyboard track lists with typeahead, polite aria-live
track-change announcements, EN/CS/SK voice commands (Web Speech
API where provided, typed fallback, same parser), podcast
captions (feed transcript fetch SSRF-guarded, VTT/SRT/
Podcasting-2.0-JSON parser, active-cue follow, click-to-seek).
Pure `plugins/music/functions/music-accessibility.ts`, server
`music.accessibilityCatalogue/episodeCaptions/parseCaptions/
voiceCommand` auto-MCP, EN/CS/SK strings, unit tests 12/12,
`.dev/scripts/music-accessibility-smoke.ts` all ok. 9 parity boxes
flipped (193 checked / 295 open); Accessibility & input section
complete. Contract `.agents/requirements/music-accessibility.md`.
Slice 23 (MCP & automation) implemented
2026-12-27: agent playback control (`music.playbackControl`,
`music.playTracks` by ids or library search, `music.nowPlaying`),
MCP resources `dockflow://state/music/{now-playing,queue,stats}` and
prompts `dockflow_music_{build_playlist,rediscover,focus_mix}`,
confirmation gating for tag write-back / playlist replace-merge-
dedupe / webhook management, deterministic EN/CS/SK
natural-language smart playlists (`music.smartPlaylistFromText`
preview + create over the rules API), and host-gated HMAC-signed
webhook hooks (track.change, playlist.*, queue.changed; retries +
delivery log, per-account JSON state). Panel Automation section,
EN/CS/SK strings, pure `plugins/music/functions/music-automation.ts`, unit tests
10/10, `.dev/scripts/music-automation-smoke.ts` all ok (loopback webhook
+ signature). 7 parity boxes flipped (184 checked / 304 open); <!-- req:music-app-0085 -->
MCP & automation section complete. Contract <!-- req:music-app-0086 -->
`.agents/requirements/music-mcp-automation.md`. Slice 22 (shell integration
completion) implemented
2026-12-27: focused-target toolbar actions + per-target context
menus for track/album/artist/playlist (`music-*` ctx targets,
primary play/play-next/queue + grouped favourite/metadata/send/
remove, customisable via the context-menu layer), sidebar
lower-section Music view (compact now-playing transport +
searchable library, lazy-loaded, `general.sidebarSection: music`),
Explorer open-with + send-to (audio files/folders: Open in Music
imports through host-gated `music.importFromHost` and plays via a
pending playback request that drains when the panel mounts; Add to
Music library imports only), host-gating audit (filesystem roots +
downloads already `hostProcedure`; shared transcode-cache clear
host-gated too). Pure target/audio-path/playback-request logic in
`plugins/music/functions/music-shell.ts`, EN/CS/SK strings, unit tests 10/10.
6 parity boxes flipped (177 checked / 311 open); Shell integration
section complete. Slice 21 (shell integration) implemented
2026-12-27:
now-playing snapshot store (`plugins/music/functions/music-shell.ts`) published by the
panel, optional `music-status` shell element (any region, click opens
Music, play/pause/next), 8 rebindable transport commands in the central
keybinding registry (palette-visible, mod+alt defaults) alongside Media
Session, omnibar contribution (diacritics-folded library suggestions
play on select; pause/next/shuffle verbs EN/CS/SK; submit falls back to
catalogue search), toolbar shuffle/repeat/lyrics + send-track-to-chat
(context-bus text item with queue), EN/CS/SK strings, unit tests 6/6.
10 parity boxes flipped (171 checked / 317 open). Slice 20
(settings & customisation) implemented 2026-12-27:
canonical `music.*` shell settings section (23 fields in
settings.json, synced per account, shown in Settings → Music) +
Music → Settings view editing the same values: stream/download
quality per network (metered detection, `?quality=` stream URLs),
normalisation/crossfade/gapless/automix/autoplay toggles, explicit
filter wired into catalogue results, notifications gate, visualizer
default, density/artwork size/accent, storage limit, scan interval,
auto-tag, lyrics/metadata source priorities, sidebar + home section
order/visibility (sidebar wired), custom EQ presets
(save/apply/delete), scrobble service config (Last.fm/ListenBrainz/
Libre.fm; token flow + submission remain, keys). Pure logic
`plugins/music/functions/music-settings.ts`, EN/CS/SK strings, unit tests 9/9.
13 parity boxes flipped (161 checked / 327 open). Slice 19
(offline & downloads) implemented 2026-12-27:
Offline panel view downloads albums/artists/playlists/smart
playlists/favourites into the client Cache Storage (index in
localStorage) at original/high-256/normal-128/low-64 quality —
transcode tiers are AAC renders cached server-side in
`data/music/transcode-cache/` and served by `?quality=` on
`/api/music/stream/:id`; storage summary per collection, size cap
with oldest-first eviction, remove/clear, auto-download
favourites + smart playlists, unmetered-only gate (save-data /
cellular / slow effective-type), offline banner + downloaded-only
filter, portable ZIP export (`Artist/Album/01 - Title` + M3U8),
phone-sync manifest + QR (phone signs in on the same network and
downloads from Offline). `music.offlineCollections/offlinePlan/
offlineStorage/clearTranscodeCache/portableExport/syncManifest`
auto-MCP, EN/CS/SK strings. Pure logic `plugins/music/functions/music-offline.ts`,
verified `.dev/scripts/music-offline-smoke.ts` (real ffmpeg transcode
cache) + unit tests. 9 parity boxes flipped (148 checked / 340
open). Slice 18 (devices & remote control) implemented 2026-12-27:
Connect-style per-account device registry (in-memory; survives panel
close, not API restart) — every signed-in client heartbeats name/
kind/playback state every 4 s and drains its remote-command queue;
Devices view lists online/offline devices with extrapolated
now-playing position, remote transport + volume, rename/forget, and
large-target car mode; transfer hands the queue + extrapolated
position + volume to another device (source paused, wireless-output
latency compensated); labelled headphone output disappearing
mid-playback pauses. `music.deviceHeartbeat/devices/deviceCommand/
transferPlayback/deviceForget` auto-MCP, EN/CS/SK strings. Pure
logic `plugins/music/functions/music-devices.ts`, verified
`.dev/scripts/music-devices-smoke.ts` + unit tests. 5 parity boxes
flipped (139 checked / 349 open); DLNA/Chromecast/AirPlay outputs
and multi-room sync remain. Slice 17 (social & sharing) implemented

per-surface privacy profile (profile page, top artists, recent plays, <!-- req:music-app-0087 -->
public playlists — all default private), token share links for
tracks/albums/playlists with start-at timestamps, link/public
visibility, expiry and revocation, save-shared-to-library (metadata
copy only, deduped by ISRC/title+artist), 1200×630 share-card PNGs
(server SVG + sharp, artwork embedded best-effort), follows +
activity feed (public shares + opted-in plays), likes, comments,
reports and blocks (sever follows, hide both ways);

socialProfilePage/followAccount/blockAccount/createShare/myShares/ <!-- req:music-app-0088 -->
revokeShare/resolveShare/likeShare/commentShare/deleteShareComment/
reportShare/saveSharedToLibrary/shareCard/activityFeed` auto-MCP,
Share & social panel view, EN/CS/SK strings, 7 new tables
(db:push on merge). Pure logic `plugins/music/functions/music-social.ts`, verified
`.dev/scripts/music-social-smoke.ts` + unit tests. 9 parity boxes flipped
(134 checked / 354 open); collaborative queue/listening party remain.
Slice 16 (artist/album enrichment) implemented 2026-12-27:
artist pages with Wikipedia bio + Wikidata/Commons image, MusicBrainz
discography completeness + missing-album detection (variant-suffix
insensitive), follow-artist new-release alerts, related artists
(MusicBrainz relations + local similar engine), album credits +
booklet/liner images (MusicBrainz + Cover Art Archive), release-variant
grouping, explicit/clean badges, own-stats track popularity;
`music.enrichmentOverview/artistPage/followedNewReleases/albumCredits/
releaseVariants/trackPopularity` auto-MCP, Enrichment panel view,
EN/CS/SK strings, 1 h in-process upstream cache + serialised
MusicBrainz requests. Pure logic `plugins/music/functions/music-enrichment.ts`,
verified `.dev/scripts/music-enrichment-smoke.ts` + unit tests + live
MusicBrainz discography check (Yzomandias). 7 parity boxes flipped
(125 checked / 363 open); album reviews and scrobble-service
popularity remain (keys). Slice 15 (global search + discovery)

instant typo-tolerant diacritics-folded search across tracks/albums/ <!-- req:music-app-0089 -->
artists/playlists with type/genre/year/lossless/source filters and
facets, recent searches (local, deduped/capped), browse home (quick
picks, jump back in, made for you, because-you-listened rows, new in
library), a local recommendation engine (artist/genre affinity,
audio-feature centroid fit, favourite/rating, unplayed boost, recency
rotation) with per-track reasons, similar artists, artist top tracks
and audio-feature neighbours; `music.globalSearch/home/
recommendations/similarArtists/artistTopTracks/audioNeighbours`
auto-MCP, Discover panel view, EN/CS/SK strings. Pure logic
`plugins/music/functions/music-discovery.ts`, verified
`.dev/scripts/music-discovery-smoke.ts` + unit tests. 7 parity boxes
flipped (118 checked / 370 open); lyric-line search (lyrics not stored
locally), external new releases and ListenBrainz remain. Slice 14
(playlist import/export + tools) implemented
2026-12-27: import M3U/M3U8/PLS/XSPF (relative paths resolved against
a base folder), Spotify/Apple CSV/TSV + JSON + plain-text tracklists,
and iTunes/Music library XML (every embedded playlist, master lists
skipped); entries match the owned library by ISRC, file location, or
normalised (diacritics/feat.-insensitive) artist+title with album/
duration agreement, previewed as a confidence + unmatched report
before import creates manual playlists from matched tracks only.
Export M3U8/CSV/JSON/XSPF/PLS (smart playlists export resolved
tracks), merge selected playlists, keep-first dedupe, permanent sort
by 8 fields, playlist stats (count/duration/size/lossless/duplicates)
with artwork collage; `music.previewPlaylistImport/importPlaylistFile/

playlistStats` auto-MCP, Playlist tools panel view, EN/CS/SK strings. <!-- req:music-app-0090 -->
Pure logic `plugins/music/functions/music-playlist-io.ts` +
`plugins/music/functions/music-playlist-tools.ts`, verified
`.dev/scripts/music-playlist-io-smoke.ts` + unit tests. 7 parity boxes
flipped (111 checked / 377 open); import-from-URL, sort undo and
playlist-detail filter/collage UI remain. Slice 13 (DJ creation
tools) implemented 2026-12-27:
server-side ffmpeg trim/convert (MP3/M4A/FLAC/OGG/Opus/WAV, bitrate,
fade in/out, loudnorm normalisation to -14 LUFS), sample (<=120s) and
ringtone (<=40s) clips with optional save-back to the library, and
playlist-to-mixtape export (single file, equal-power crossfades,
per-track normalise, embedded chapters on MP3/M4A plus a CUE sheet,

`music.clipExport/convertTrack/mixtapeExport` auto-MCP, Create panel <!-- req:music-app-0091 -->
view, EN/CS/SK strings. Pure logic `plugins/music/functions/music-creation.ts`,
verified `.dev/scripts/music-creation-smoke.ts` (real renders, chapters
probed back) + unit tests. 4 parity boxes flipped (104 checked / 384
open); DJ decks/hot cues/beatgrid/record-mix remain. Slice 12
(automix / harmonic mixing) implemented 2026-12-27:
transition scoring over slice-11 analysis (Camelot key relation incl.
relative/adjacent/energy-boost/mood-shift, BPM folded for half/double
time, energy-arc fit, loudness step) with a crossfade plan per pair
(2/5/8/12s, equal-power/s-curve/linear, tempo adjust within +/-8%,
intro/outro-silence-aware start), greedy set ordering from a seed with
artist spacing and build/peak/flat/cooldown energy arcs, ranked
harmonic-next candidates, deterministic seeded smart shuffle with
artist-spacing repair; `music.automixPlan/harmonicNext/
automixSavePlaylist` auto-MCP, Automix panel view (generate, transition
readout, play-as-queue, save-as-playlist), EN/CS/SK strings. Pure logic
`plugins/music/functions/music-automix.ts`, verified `.dev/scripts/music-automix-smoke.ts`.
3 parity boxes flipped (100 checked / 388 open); crossfade execution in
the playback engine (dual deck) remains. Slice 11 (server audio
analysis) implemented 2026-12-27:
loudness via ffmpeg loudnorm (integrated LUFS, true peak, LRA,
peak-capped normalisation gain), BPM (onset-envelope autocorrelation),
key + Camelot (chromagram + Krumhansl profiles, harmonic-compatibility
helper), energy/danceability/valence heuristic estimation, silence
segments + intro/outro + section markers; results stored on the track
(filterable loudness/energy/danceability/valence columns + full
`analysis` JSON, db:push required on merge), BPM/musical-key metadata
filled from detection, smart-playlist fields energy/danceability/
valence/loudnessLufs + High energy / Workout tempo templates (9),
per-account analysis queue (progress/pause/resume/cancel, explicit
opt-in) and Analysis panel view (coverage, averages, Camelot
distribution, energetic/loudest/quietest rankings);

analysisQueueControl/analysisOverview` auto-MCP. Pure logic <!-- req:music-app-0092 -->
`plugins/music/functions/music-analysis.ts`, verified `.dev/scripts/music-analysis-smoke.ts`
(120 BPM click, C-major/A-minor chords, loudnorm parse). 8 parity
boxes flipped (97 checked / 391 open). Slice 10 (Now Playing +
visualizers) implemented 2026-12-27:
full Now Playing view (large artwork, blurred backdrop, artwork-palette
theme with accent fallback, transport/favourite/add-to-playlist/
go-to-artist-album/queue/fullscreen), canvas visualizers fed by an
AnalyserNode tap on the EQ graph (spectrum log-spaced bars, live
waveform, oscilloscope, aurora, ambient colour wash; beat pulse from
bass energy; 5 presets, fps cap, FFT size, reduced-motion caps),
server waveform overview (`music.waveform`, ffmpeg mono-8kHz peaks,
cached, owned server-resident tracks; click-to-seek peak strip),
synced lyrics in Now Playing with per-track remembered offset
(+/-250 ms steps), optional track-change notifications (hidden tab
only, permission on enable). Pure logic `plugins/music/functions/music-visualizer.ts`,
verified `.dev/scripts/music-visualizer-smoke.ts` + generated-tone ffmpeg
peaks. 16 parity boxes flipped (89 checked / 399 open). Slice 9 (podcasts) implemented 2026-12-27: subscribe by
RSS/Atom feed URL or Apple directory search, episode sync on refresh
(guid dedupe), resume position + played/unplayed/in-progress state
(progress saved throttled + on pause/end, private mode gates history),
timestamped bookmarks with notes, OPML import/export, same-origin
episode proxy with Range forwarding; `music.podcast*` auto-MCP,
tables music_podcasts/music_podcast_episodes/music_podcast_bookmarks
(db:push required on merge). Pure logic `plugins/music/functions/music-podcast.ts`,
verified `.dev/scripts/music-podcast-smoke.ts` + live directory search and
live feed parse. 5 parity boxes flipped (73 checked / 415 open).
Slice 8 (internet radio) implemented 2026-12-27: Radio Browser
directory search/browse by name/country/genre/language (server-side,
hidebroken, click-ordered, deduped), custom station URLs with PLS/M3U
playlist resolution, `music_stations` table (db:push required on merge)
with favourites + recently played (play count/last played, history
snapshot unless private mode), Icecast/Shoutcast playback through a
same-origin SSRF-guarded stream proxy (HLS direct), ICY now-playing
title + bitrate polled server-side; `music.radioStations/radioSearch/
radioAddStation/radioToggleFavourite/radioRemoveStation/radioRecordPlay/
radioNowPlaying` auto-MCP. Pure logic `plugins/music/functions/music-radio.ts`, verified
`.dev/scripts/music-radio-smoke.ts` + live Radio Browser search. 5 parity
boxes flipped (68 checked / 420 open). Slice 7 (listening stats + history) implemented 2026-12-27:
period dashboard (7/30/90/365 days, all time) with top
tracks/artists/albums/genres, listening-clock heatmap (weekday x
hour), current/longest streaks, active days, milestones, taste
profile (top genre share, average BPM/year/rating, favourite and
repeat share), searchable history (diacritics-insensitive) with
CSV/JSON export, delete-history (all / before / range), private
listening mode (plays not recorded, persisted locally);
`music.statistics({period})`, `music.history({query,period})`,
`music.exportHistory`, `music.deleteHistory` auto-MCP. Pure logic
`plugins/music/functions/music-stats.ts`, verified `.dev/scripts/music-stats-smoke.ts`.
8 parity boxes flipped (63 checked / 425 open). Slice 6 (metadata power) implemented 2026-12-27: album-artist/
composer/genre/year/track/disc/rating/BPM/musical-key columns (db:push
required on merge), ffprobe tag extraction (ID3/Vorbis/MP4 names) +
filename-pattern fallback on import, single + batch tag editor
(multi-select, common values, touched-fields-only, per-field clear,
star rating), Genres/Composers/Years views with decade chips,
album-artist grouping with disc/track order, metadata search/sort
(year/genre/rating), genre/decade/rating statistics, metadata in
CSV/JSON export, smart-playlist fields genre/composer/album-artist/
year/rating/BPM/key + Top rated template (7 templates),
`music.updateTrackMetadata`/`music.metadataFacets` auto-MCP. Pure
logic `plugins/music/functions/music-metadata.ts`, verified
`.dev/scripts/music-metadata-smoke.ts` (7 checks). 8 parity boxes flipped
(55 checked / 433 open). Slice 5 (smart playlists) implemented 2026-12-27: rule builder
(field/operator/value, all/any), live server evaluation over library +
play history (`kind`/`rules` on music_playlists, trackIds resolved on
read), limit by most/least recent/most played/day-seeded random,
6 templates (never played, forgotten favourites, new this month, most
played, lossless, recently played), preview count, static snapshot,
edit rules; `music.createSmartPlaylist/updateSmartPlaylistRules/
previewSmartPlaylist/smartPlaylistTemplates/snapshotSmartPlaylist`
auto-MCP. Pure logic `plugins/music/functions/music-smart-playlist.ts`, verified
`.dev/scripts/music-smart-playlist-smoke.ts` (10 checks). 6 parity boxes
flipped (47 checked / 441 open). Slice 4 (playback engine) implemented 2026-12-27: WebAudio
10-band EQ (32Hz-16kHz shelves/peaking, 8 presets + custom sliders),
playback speed 0.5-3x with pitch preservation, volume/mute, seek
-10s/+30s, A-B loop, sleep timer (minutes/end-of-track), buffering
indicator, error-skip recovery, next-track preload; prefs persist in
localStorage. Pure logic `plugins/music/functions/music-playback.ts`, controls
`plugins/music/components/music/music-playback-controls.tsx`, verified
`.dev/scripts/music-playback-smoke.ts` (21 checks). 10 parity boxes flipped
(41 checked / 447 open). Slice 3 (library browsing/history) implemented 2026-12-27:
songs/albums/artists/favourites/recent views with in-library
diacritics-insensitive search + sort (title/artist/album/duration/date
added), album/artist grouping with play-context, `music_history` table
+ `recordPlay`/`history`/`statistics`/`exportLibrary`/`exportPlaylist` <!-- req:music-app-0093 -->
(auto-MCP), statistics view (counts/hours/size/residency, most-played, <!-- req:music-app-0094 -->
recently played/added), M3U8/CSV/JSON export, Media Session lock-screen
controls, synced LRC lyrics with active-line highlight + click-to-seek.
Pure logic in `plugins/music/functions/music-library.ts`, verified
`.dev/scripts/music-library-smoke.ts` (17 checks). Slice 2 (queue/playlists)
implemented 2026-12-27: persisted
`music_queue` per account (item snapshots, context label, shuffle/repeat,
debounced write-back, survives reload), queue view (play-next/append,
drag+button reorder, jump, remove, clear, shuffle-in-place, dedupe,
total duration, save-as-playlist), playlists sidebar + detail (create/
rename/delete/duplicate, add-from-library, drag reorder, remove, play
all, count+duration), transport next/prev/shuffle/repeat in panel +
titlebar toolbar, auto-advance on ended. 14 parity boxes flipped
(17 checked / 467 open). Slice 1 implemented 2026-12-27 with recommended defaults (raw WebAudio,
ffmpeg/ffprobe system binaries for probe, hand-written MusicBrainz/Deezer/iTunes/
LRCLIB clients, yt-dlp in ~/workspace/tools/music, aria2 system package; no new
npm deps). Panel `music`, `music.*` tRPC auto-MCP, tables music_tracks/
music_playlists/music_acquisitions (db:push applied), server objects in
data/music/objects + range stream /api/music/stream/:id, client-device
registration + local playback, catalogue search/lyrics/YouTube match,
acquisition magnet/YouTube/HTTP with rights attestation. Verified
.dev/scripts/music-smoke.ts incl. live Yzomandias catalogue + LRCLIB lyrics. Checklist: `.agents/requirements/music.md` (488 boxes, all unchecked). Dependency choices D1–D16 below need the maintainer's picks before
slice 1 (standing rule: discuss dependencies before adding features).
Decisions recorded: the library lives **either on the
client device or in the server DB/storage, both first-class** (§2.1);
full catalogue search for any song with metadata/lyrics, streaming and
downloading from free providers, paste-a-magnet / paste-a-YouTube-link
download+import, and automatic YouTube source matching (§6.1).

A Dockflow panel that is a full music player at Spotify + Apple Music <!-- req:music-app-0095 -->
parity and beyond, built only on OSS/free components: a library that
lives on the client device, in the server DB/storage, or both at once
(one logical library over every copy), full catalogue search for any
song (MusicBrainz/Discogs/Deezer/iTunes metadata, LRCLIB/Genius
lyrics), streaming/downloading from free providers, user-pasted
magnet/YouTube-link acquisition, rich metadata, playlists (manual, smart,
collaborative), queue, synced lyrics, visualizers, podcasts/audiobooks,
internet radio, legal free/CC remote catalogues (Jamendo, Internet
Archive), the user's own servers (Subsonic/Navidrome, Jellyfin, WebDAV,
S3), scrobbling/stats, device handoff, offline downloads, DJ tools, and
server-side audio analysis (loudness, BPM, key, stems). No commercial
catalogue and no DRM circumvention — parity is in features and polish,
not in licensed content.

  catalogue entry, heavy-panel prefetch policy (visualizer code lazy). <!-- req:music-app-0096 -->
- In-panel sidebar (Library: Songs/Albums/Artists/Genres/Folders; <!-- req:music-app-0097 -->
  Playlists incl. folders + smart; Radio; Podcasts; Sources), main
  content area per section, album/artist/playlist/genre pages.

  queue, lyrics, devices, EQ, sleep timer live in the **global
  titlebar toolbar** via contributions; focused-target actions carry
  selection-scoped ops (play next, add to playlist, edit tags, …).
- Shell-level surfaces outside the panel: <!-- req:music-app-0098 -->
  - Mini player bar (shell element, optional status-bar now-playing). <!-- req:music-app-0099 -->
  - Playback engine singleton (survives panel close, tab churn). <!-- req:music-app-0100 -->
  - Media Session + media keys; track-change notifications (opt-in). <!-- req:music-app-0101 -->
  - PiP/fullscreen now-playing with lyrics/visualizer. <!-- req:music-app-0102 -->

  `music-artist`, `music-playlist`, `music-queue-item`, <!-- req:music-app-0103 -->
  `music-station`, `music-episode` — grouped actions, customisable.
- Omnibar: library search (tracks/albums/artists/playlists/lyrics), <!-- req:music-app-0104 -->
  play commands. Command palette: transport + "play album/playlist X".
- Keybindings: space/k play-pause, j/l seek, n/p next/prev, s shuffle, <!-- req:music-app-0105 -->
  r repeat, q queue, l lyrics — scoped to panel focus, rebindable,
  shell bindings win conflicts; global media keys always active.
- Explorer integration: open-with for audio files/folders, send-to <!-- req:music-app-0106 -->
  Music library; context-bus item kinds for track/playlist (send to
  Agent/assistant-bridge/ACP).
  Agent/assistant/ACP).
- Persistence: library catalogue/queue/playlists/history in Postgres <!-- req:music-app-0107 -->
  per account + localStorage mirror ("data everywhere"); audio bytes
  live wherever their source lives (client device, server object
  store, remote provider — §2.1). Queue and playback position survive
  reload; revisioned saves (ADR-0027).

### 2. Data model (server-authoritative) <!-- req:music-app-0108 -->

Postgres tables (all per-account unless noted): <!-- req:music-app-0109 -->

music_sources      { id, kind: client-folder|client-files|server-library|server-folder|upload| <!-- req:music-app-0110 -->
                           subsonic|jellyfin|webdav|s3|jamendo|archive|radio|podcast|youtube|magnet,
                     residency: client|server|remote, deviceId? (client sources),
                     name, config (encrypted where secret), enabled, lastScanAt, stats,
                     permissionState?: granted|prompt|denied|unknown, available }
music_tracks       { id, /* logical recording; bytes live in locations */
                     durationMs, fingerprint?, waveformPeaks?,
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
music_track_locations { id, trackId, sourceId, pathOrUri, format, codec, bitrate, sampleRate,
                     bitDepth, sizeBytes, mtime, contentHash?, cueOffsetMs?, cueEndMs?,
                     availability: available|device-offline|permission-needed|missing|remote,
                     lastSeenAt, isPreferred }
music_catalogue_refs { id, trackId?, provider: musicbrainz|discogs|deezer|itunes|genius|lrclib|
                     youtube|jamendo|archive, externalId, url, matchScore, matchedBy, payloadCache }
music_acquisitions { id, kind: magnet|youtube|free-provider|http|upload, input, status:
                     queued|downloading|probing|matching|awaiting-confirm|importing|done|failed|cancelled,
                     progress, targetResidency: client|server, targetSourceId, deviceId?,
                     matchedTrackId?, rightsAttestedAt, error?, createdAt, updatedAt }
music_uploads      { id, sourceId, filename, sizeBytes, chunkState, contentHash?, expiresAt }

- A track is one logical recording; **locations** are its copies (a <!-- req:music-app-0111 -->
  client-device file, a server object, a remote stream reference, a
  YouTube source). Playlists/queue/history/favourites reference the
  logical track, never a copy, so migrating or adding a copy changes
  nothing user-visible. CUE-sheet albums materialise as virtual tracks
  whose location carries the file + offset range.
- The playback resolver picks the best available location per play: <!-- req:music-app-0112 -->
  same-device client file (zero network) → server original → server
  transcode → free-provider stream → online owner-device relay →
  YouTube embed. Quality preference and data-saver settings reorder
  the middle of that list; unavailable locations explain themselves
  ("on a configured Mac — device offline", "permission needed").
- Metadata overrides live in the DB; tag write-back to files is an <!-- req:music-app-0113 -->
  explicit, host-gated, undoable operation — scanning never mutates

- Server-resident audio bytes live in a content-addressed object store <!-- req:music-app-0114 -->
  (`data/music/objects/<hash>`, deduped by content hash, reference
  counted); Postgres holds the catalogue/metadata — "in the DB" from
  the user's seat, object files underneath (blobs in Postgres would
  bloat backups and defeat range streaming). Artwork likewise under
  `data/music/artwork/<hash>` with server-generated thumbnails
  (64/128/256/512); DB holds hashes only.
- Remote catalogue items are references (`remoteRef` = source + id + <!-- req:music-app-0115 -->
  licence), resolved to stream URLs at play time; they join playlists
  and history exactly like local tracks.
- Schema versioned; migrations forward-only, one step per version. <!-- req:music-app-0116 -->

#### 2.1 Residency: client device ⇄ server DB <!-- req:music-app-0117 -->

Both residencies are equal, mixable per source and per track, and <!-- req:music-app-0118 -->
interconvertible. One library UI over all of them; every track/album
shows where its copies live (device / server / remote badges).

- Browser: File System Access API (`showDirectoryPicker`, Chromium); <!-- req:music-app-0119 -->
  directory/file handles persist in IndexedDB on that device only,
  permission re-granted per browser rules (one-click re-grant prompt
  in the panel, never a silent failure). Firefox/Safari fallback:
  `<input webkitdirectory>` / drag-and-drop import (session files, or
  upload-to-server offered), OPFS as an in-browser library store.
- Tauri: native dialog + fs + watcher; paths registered per device, <!-- req:music-app-0120 -->
  bit-perfect/exclusive output possible (§4).
- Scan protocol: the client enumerates the folder and sends a manifest <!-- req:music-app-0121 -->
  (relative path, size, mtime) — never absolute paths or handles; the
  server diffs against known locations and requests bytes only for
  new/changed files, which stream up **transiently** for tag/artwork/
  fingerprint/analysis and are discarded after processing unless the
  user chooses "also keep on server". Metadata therefore stays
  server-computed (server-processing rule) while bytes stay home.
  A lightweight client-side tag pre-read is allowed only as optimistic
  display while the server scan runs.
- Playback: local object URL / Tauri asset protocol straight into the <!-- req:music-app-0122 -->
  WebAudio graph — instant start, no upload, works with the server
  unreachable for already-catalogued tracks. Exotic codecs the browser
  cannot decode: transient upload → server transcode (cached; keeping
  the transcode creates a server location, offered explicitly), or
  Tauri native decode.
- Other devices see the catalogue; playback there resolves to a server <!-- req:music-app-0123 -->
  copy if one exists, else an **owner-device relay** (the owning
  client streams ranges through the server over websocket while online,
  consent + bandwidth caps in settings), else a clear unavailable
  state with one-click "copy to server" next time the device is online.
- Tag write-back writes through the handle (FSA writable / Tauri fs), <!-- req:music-app-0124 -->
  host-equivalent confirmation, undo snapshot kept server-side.

**Server DB/storage library** — files uploaded/imported to Dockflow: <!-- req:music-app-0125 -->

- Ingest: browser upload (resumable chunks, `music_uploads`), Explorer <!-- req:music-app-0126 -->
  send-to, acquisition pipeline (§6.1), server folder roots
  (host-gated), own-server mirrors (Subsonic/Jellyfin/WebDAV/S3).
- Bytes in the content-addressed object store; catalogue in Postgres; <!-- req:music-app-0127 -->
  range streaming + transcode profiles to every signed-in device;
  per-account quota + usage; backup/restore covers objects + DB.
- This is the always-available copy: handoff, DLNA, multi-room, <!-- req:music-app-0128 -->
  offline downloads and analysis all read from it.

**Unified source abstraction** — every source implements one contract, <!-- req:music-app-0129 -->
whatever its residency:

interface MusicSource { <!-- req:music-app-0130 -->
  residency: 'client' | 'server' | 'remote'
  capabilities: { scan, watch, openRange, writeTags, delete, download,
                  stream, relay }  // booleans, UI/API adapt
  listManifest(): AsyncIterable<{ relPath, sizeBytes, mtime }>
  openRange(location, start, end): AsyncIterable<Uint8Array>
  availability(): 'available' | 'device-offline' | 'permission-needed'

Client sources are implemented by the owning client and driven by the <!-- req:music-app-0131 -->
server over the scan/relay protocol; server/remote sources run
server-side. Scan, match, enrich, dedupe, playlist and MCP surfaces
only ever see the abstraction.

**Migration** — copy/move between residencies is a first-class job: <!-- req:music-app-0132 -->
client → server (upload + hash verify), server → client (download into
a granted folder via FSA/Tauri write), both directions dedupe by
content hash + fingerprint, progress/cancel, source copy kept or
removed per user choice. "Make available everywhere" = ensure a server
location; "keep only on this device" = delete server locations
(confirmation-gated).

### 3. Server processing split (ADR-0017 tiers) <!-- req:music-app-0133 -->

Server (authoritative, heavy): <!-- req:music-app-0134 -->

- Library scan/watch, tag parse + write, artwork extract/thumbnail. <!-- req:music-app-0135 -->
- Transcoding (ffmpeg): quality profiles, exotic-format decode, <!-- req:music-app-0136 -->
  radio recording, mixtape/ringtone/clip export, stem separation.
- Analysis: loudness (EBU R128), BPM, key, waveform peaks, <!-- req:music-app-0137 -->
  fingerprint (Chromaprint), lyrics transcription (later slice).
- Enrichment fetches: MusicBrainz, Cover Art Archive, LRCLIB, <!-- req:music-app-0138 -->
  ListenBrainz, Radio Browser, Jamendo, Internet Archive — cached,
  rate-limited, attributed; no client-direct third-party calls.
- Search index, smart-playlist evaluation, recommendation/stats <!-- req:music-app-0139 -->
  computation, Wrapped generation.
- Stream serving: range requests, transcode-on-demand with cache, <!-- req:music-app-0140 -->
  DLNA push, multi-room coordination, device handoff state.
- Catalogue search/matching across MusicBrainz/Discogs/Deezer/iTunes/ <!-- req:music-app-0141 -->
  Genius/LRCLIB/YouTube (§6.1), acquisition jobs (yt-dlp, torrent,
  free-provider download) into quarantine staging, then import.
- Client-source coordination: manifest diffing, transient-byte <!-- req:music-app-0142 -->
  analysis, owner-device relay brokering (bytes pass through, capped,
  never stored unless the user keeps a server copy).

Client (frontend only): <!-- req:music-app-0143 -->

- Rendering lists/pages/player/lyrics/visualizers; capturing commands. <!-- req:music-app-0144 -->
- Audio rendering: decode + WebAudio graph (EQ, crossfade, gapless <!-- req:music-app-0145 -->
  scheduling, visualizer analysers) — the playback equivalent of
  terminal rendering; no library/metadata logic client-side.
- Optimistic echo: queue/playlist/favourite edits apply instantly, <!-- req:music-app-0146 -->
  reconcile on server revision; playback position reported throttled.
- Offline cache: downloaded files + artwork in Cache Storage/OPFS, <!-- req:music-app-0147 -->
  eviction by quota; server remains authoritative for the catalogue.
- Custodian of client-resident bytes: FSA/Tauri handles, folder <!-- req:music-app-0148 -->
  enumeration + manifest, local playback, transient upload for
  analysis/transcode, relay serving to the user's other devices,
  write-back through the handle. The client never computes catalogue
  metadata authoritatively — it supplies bytes and renders results.

Latency tiers: <!-- req:music-app-0149 -->

- Tier 0 (instant, client): transport, seek within buffer, volume, EQ. <!-- req:music-app-0150 -->
- Tier 1 (<300 ms LAN): play start from a client-device file (local, <!-- req:music-app-0151 -->
  effectively tier 0) or server range stream, queue edits, search
  (server index + client cache), catalogue search (cached providers).
- Tier 2 (seconds, async jobs): scan, transcode, analysis, enrichment, <!-- req:music-app-0152 -->
  stem separation — progress via websocket/SSE, cancellable.

### 4. Playback engine contract <!-- req:music-app-0153 -->

- One engine per client, shell-level; state machine <!-- req:music-app-0154 -->
  `idle|loading|playing|paused|buffering|error` published to all
  surfaces (panel, mini player, toolbar, status bar, MCP resource).
- Two-deck WebAudio graph: deck A/B `MediaElementSource` (or <!-- req:music-app-0155 -->
  `AudioBufferSource` for short/cue tracks) → per-deck gain (crossfade
  curves) → EQ (biquad chain) → loudness gain → analyser taps
  (visualizers) → destination. Gapless = sample-accurate deck handoff
  with preloaded next track; automix aligns crossfade to analysed
  outro/intro energy.
- Source resolution per play (§2 rules): client-device location plays <!-- req:music-app-0156 -->
  from a local object URL/Tauri asset; server location streams
  `GET /api/music/stream/:locationId?profile=…` with Range support
  (original when browser-playable, ffmpeg transcode otherwise, cached);
  free-provider location streams the provider URL via server proxy
  (attribution + licence shown); YouTube location plays through the
  official embed player as a deck source; owner-device relay streams
  ranges brokered by the server. Signed, session-scoped, host-access
  aware; no path leakage. The deck graph is identical for every
  residency — only the byte source differs.
- Position/queue sync: server holds canonical queue + position per <!-- req:music-app-0157 -->
  account; active device reports position every 5 s and on pause;
  handoff transfers queue + position + shuffle/repeat to target device.
- Errors: corrupt file → skip + surface; stream stall → retry with <!-- req:music-app-0158 -->
  lower profile; all failures visible, never silent stalls.

### 5. API surface (tRPC `music.*` → MCP tools) <!-- req:music-app-0159 -->

- Library: `sources.list/add/remove/scan` (incl. `addClientFolder` <!-- req:music-app-0160 -->
  registration — handle stays on device), `tracks.search/list/get`,
  `albums.*`, `artists.*`, `genres.*`, `folders.*`, `stats`,
  `locations.list/prefer/remove`, `migrate.copy/move` (client ⇄ server),
  `uploads.init/chunk/complete` (resumable server ingest).
- Catalogue & acquisition: `catalogue.search` (any song: MusicBrainz + <!-- req:music-app-0161 -->
  Discogs + Deezer + iTunes merged, diacritics-insensitive),
  `catalogue.get` (metadata/artwork/lyrics/YouTube matches),
  `acquire.fromLink` (magnet / YouTube / free-provider / HTTP),
  `acquire.jobs/cancel/confirmMatch`, `youtube.match` (auto-match a
  track/catalogue entry to YouTube sources).
- Metadata: `tracks.updateTags` (DB override), `tracks.writeTags` <!-- req:music-app-0162 -->
  (host-gated, confirmation), `enrich.lookup/apply`, `artwork.set`.
- Playlists: `playlists.list/get/create/update/delete`, <!-- req:music-app-0163 -->
  `playlists.addItems/removeItems/reorder`, `smart.preview/evaluate`,
  `playlists.import/export`, collaboration invites.
- Playback: `queue.get/set/insert/remove/reorder/clear`, <!-- req:music-app-0164 -->
  `playback.state/report/handoff`, `devices.list`.
- History/stats: `history.list`, `stats.dashboard`, `stats.wrapped`, <!-- req:music-app-0165 -->
  scrobble connection management.
- Remote: `radio.search/stations`, `podcasts.subscribe/episodes`, <!-- req:music-app-0166 -->
  `catalogue.search` (Jamendo/Archive), `lyrics.get/fetch`.
- Jobs: `jobs.list/cancel` (scan/transcode/analysis progress). <!-- req:music-app-0167 -->
- Destructive/secret ops (delete source/files, tag write-back, clear <!-- req:music-app-0168 -->
  history) are confirmation-gated in MCP and host-gated in UI.
- Resources: `dockflow://state/music/{now-playing,queue,stats}`. <!-- req:music-app-0169 -->
  Prompts: build-playlist, rediscover-library, focus-mix.

- Allowed: user's files (client-device or server-resident); user's own <!-- req:music-app-0170 -->
  servers (Subsonic/Navidrome, Jellyfin, WebDAV, S3, SMB/NFS mounts);
  CC/free catalogues with licence display (Jamendo, Internet Archive,
  Free Music Archive, Audius); internet radio streams; podcast RSS;
  metadata APIs (MusicBrainz, Discogs, Deezer, iTunes Search, Cover
  Art Archive, LRCLIB, Genius metadata, ListenBrainz, Radio Browser).
- Catalogue search covers **any song** at metadata level (that is what <!-- req:music-app-0171 -->
  MusicBrainz/Discogs/Deezer/iTunes publish); audio itself comes only
  from the user's library, free/CC providers, or user-initiated
  acquisition (§6.1). A catalogue hit with no playable source offers:
  stream from a free provider if matched, YouTube embed/match, import
  local file, or acquire via pasted link.

  Spotify/Apple parity is feature parity over personal + free content
  plus the user's own acquisition choices.
- Source plugin API: a source implements `search/browse/resolveStream/ <!-- req:music-app-0172 -->
  licence` so new legal catalogues land without core changes.

#### 6.1 Acquisition pipeline <!-- req:music-app-0173 -->

Paste a magnet link, a YouTube link, a free-provider link, or pick <!-- req:music-app-0174 -->
"download" on a free-provider/catalogue match → one pipeline:

1. **Classify + attest**: input type detected (magnet / YouTube / <!-- req:music-app-0175 -->
   Jamendo/Archive/Audius / direct HTTP audio); host-access required;
   the user confirms they have the right to download/import this
   content (attestation + timestamp stored on the job, §2). Per-item,
   explicit — no silent bulk acquisition.
2. **Download to quarantine staging** (server job, progress/cancel/ <!-- req:music-app-0176 -->
   resume): magnet via torrent client (D14, seeding off by default,
   ratio/time caps if enabled, peer count + speed shown); YouTube via
   yt-dlp (D13, best audio format, metadata + thumbnail sidecars);
   free providers via direct HTTPS. Size caps, disk quota, timeouts.
3. **Probe + sanitise**: ffprobe validation, format/codec inventory, <!-- req:music-app-0177 -->
   embedded-artwork/lyrics extraction; nothing executes; archives
   (album torrents) unpacked with path-traversal + zip-bomb guards;
   multi-file results become an album import set.
4. **Match**: fingerprint (Chromaprint) + tag/title/duration matching <!-- req:music-app-0178 -->
   against MusicBrainz (recording/release) and the existing library
   (dedupe: same recording already owned → offer skip/replace/add
   copy). YouTube auto-match runs the same matcher in reverse for
   catalogue/library tracks: title/artist/duration/channel heuristics
   + MusicBrainz URL relations, scored candidates, user confirms low- <!-- req:music-app-0179 -->
   confidence matches; matched YouTube source is stored as a location <!-- req:music-app-0180 -->
   (embed-playable immediately, downloadable via this pipeline).
5. **Enrich**: canonical tags, artwork (Cover Art Archive / provider / <!-- req:music-app-0181 -->
   video thumbnail), lyrics (LRCLIB → Genius), ReplayGain/loudness,
   BPM/key analysis queued.
6. **Import to chosen residency**: server object store (default, <!-- req:music-app-0182 -->
   available everywhere) or pushed to a client-device folder (FSA/
   Tauri write, device must be online; otherwise queued until it is).
   Added to library + optionally a playlist; job history retained.

Legality notes (stated plainly in UI copy at the attest step): <!-- req:music-app-0183 -->

platform terms and copyright law depending on the content and <!-- req:music-app-0184 -->
jurisdiction — Dockflow ships the neutral tool (yt-dlp/torrent are
general-purpose OSS), provides no infringing index or catalogue of
pirated content, and the user is responsible for only acquiring
content they have rights to (own uploads, CC/free releases, public
domain, purchased downloads). Free/CC provider downloads carry their
licence into the track record and are always allowed. Official
YouTube embed playback is the default YouTube path; download is the
explicit user-initiated exception.

Catalogue coverage requirement: CZ/SK artists are first-class — <!-- req:music-app-0185 -->
diacritics-insensitive search (folded + exact ranking), alias/“feat.”
handling, MusicBrainz + Discogs + Deezer + iTunes merged results,
LRCLIB/Genius lyrics. Acceptance test in §9 (Yzomandias).

### 7. Dependency options (the maintainer picks; recommendations first) <!-- req:music-app-0186 -->

#### D1. Client audio engine <!-- req:music-app-0187 -->

- **Recommended: raw WebAudio + `<audio>` elements** — full control of <!-- req:music-app-0188 -->
  gapless/crossfade/EQ/analysers, zero deps, matches final-architecture
  rule. Cost: we write the deck scheduler ourselves (~small).
- Howler.js — easy sprites/fades, but abstracts away the graph we need <!-- req:music-app-0189 -->
  for EQ/visualizers/gapless; would fight it later.
- Tone.js — powerful music-production graph, heavy, wrong centre of <!-- req:music-app-0190 -->
  gravity for a player.

#### D2. Server media engine <!-- req:music-app-0191 -->

- **Recommended: ffmpeg binary** in `~/workspace/tools/` (like <!-- req:music-app-0192 -->
  typst/pandoc), spawned per job with caps — decode/encode everything,
  loudness, waveform, stems pre/post. Licence: LGPL build (avoid
  GPL-only codecs) keeps commercial options open.
- fluent-ffmpeg wrapper — unmaintained; spawn directly instead. <!-- req:music-app-0193 -->
- WASM ffmpeg in client — violates server-processing rule, huge. <!-- req:music-app-0194 -->

#### D3. Tag parsing/writing (server) <!-- req:music-app-0195 -->

- **Recommended: `music-metadata`** (MIT, TS) for reading all formats; <!-- req:music-app-0196 -->
  write-back via ffmpeg `-metadata` + format-specific care, or
  `node-taglib-sharp` (LGPL) if write fidelity demands it.
- TagLib native binary — best write fidelity, extra native dep. <!-- req:music-app-0197 -->

#### D4. Fingerprinting / identification <!-- req:music-app-0198 -->

- **Recommended: Chromaprint `fpcalc` binary** + AcoustID/MusicBrainz <!-- req:music-app-0199 -->
  lookup — dedupe, auto-tag, identify. Free API key needed (maintainer-provided).
- Essentia — richer analysis (BPM/key/mood), AGPL; see D6. <!-- req:music-app-0200 -->

#### D5. Lyrics source <!-- req:music-app-0201 -->

- **Recommended: LRCLIB** (free, synced, no key) + embedded/sidecar <!-- req:music-app-0202 -->
  first. Musixmatch/Genius — commercial terms, avoid as core.

#### D6. Audio analysis (BPM/key/energy) <!-- req:music-app-0203 -->

- **Recommended: ffmpeg loudness + aubio (GPL) or Essentia (AGPL) <!-- req:music-app-0204 -->
  server binary** — pick by licence appetite; both server-only so
  copyleft exposure is contained but real if commercialising.
- Pure-TS DSP (meyda etc.) — weaker BPM/key accuracy, client-side. <!-- req:music-app-0205 -->

#### D7. Stem separation / karaoke <!-- req:music-app-0206 -->

- **Recommended: Demucs (MIT) server job**, CPU-slow but async; <!-- req:music-app-0207 -->
  cached per track. Spleeter (MIT, TF) — heavier runtime.

#### D8. Visualizers <!-- req:music-app-0208 -->

- **Recommended: custom WebGPU + Canvas2D analysers** (consistent with <!-- req:music-app-0209 -->
  Image/Vector/3D final architecture) + **projectM** (LGPL, MilkDrop
  presets) via WASM as one preset engine.
- butterchurn (MIT, MilkDrop in WebGL) — easy, WebGL not WebGPU. <!-- req:music-app-0210 -->

#### D9. Remote catalogue clients <!-- req:music-app-0211 -->

- **Recommended: direct REST clients we write** for Jamendo, Internet <!-- req:music-app-0212 -->
  Archive, Radio Browser, MusicBrainz, ListenBrainz, LRCLIB — small,
  no SDK lock-in, server-side caching/rate limits.
- Subsonic API client (Navidrome/Airsonic) + Jellyfin client — write <!-- req:music-app-0213 -->
  against their public APIs; no new deps.

#### D10. Search index <!-- req:music-app-0214 -->

- **Recommended: Postgres** (tsvector + trigram) — already the store, <!-- req:music-app-0215 -->
  100k tracks trivial, no new service.
- Meilisearch/Typesense sidecar — nicer typo tolerance, extra service <!-- req:music-app-0216 -->
  to run/backup; revisit only if PG search disappoints.

#### D11. DLNA / casting <!-- req:music-app-0217 -->

- **Recommended: minimal UPnP AVTransport client we write** (SSDP + <!-- req:music-app-0218 -->
  SOAP) server-side for LAN renderers.
- Chromecast sender SDK — Google terms/registration; later, optional. <!-- req:music-app-0219 -->

#### D12. Scrobbling/stats <!-- req:music-app-0220 -->

- **Recommended: ListenBrainz** (open, no key friction) + Last.fm <!-- req:music-app-0221 -->
  optional (API key, maintainer account).

#### D13. YouTube / link acquisition <!-- req:music-app-0222 -->

- **Recommended: yt-dlp binary** in `~/workspace/tools/` (Unlicense, <!-- req:music-app-0223 -->
  spawned per job like ffmpeg; best-audio format selection, metadata/
  thumbnail sidecars, playlist expansion with caps). Self-updates
  matter (YouTube changes often) — pinned version + update check in
  setup status.
- YouTube Data API v3 (official search/match + embed; quota + API key, <!-- req:music-app-0224 -->
  maintainer-provided) for **matching/search**, yt-dlp only for user-pasted-link
  download. Recommended combination: API for match, yt-dlp for fetch;
  yt-dlp `ytsearch` as no-key fallback.
- youtubei.js (Innertube client) — no binary, breaks with YouTube <!-- req:music-app-0225 -->
  changes, ToS-grey; fallback only.

#### D14. Torrent client (magnet acquisition) <!-- req:music-app-0226 -->

- **Recommended: aria2 binary** (`aria2c`, GPL-2.0, server-side): <!-- req:music-app-0227 -->
  magnet + torrent + HTTP in one engine, JSON-RPC control, resume,
  seeding caps/off, mature. Licence noted if commercialising.
- libtorrent-rasterbar (BSD) via a Python worker (CAD-kernel pattern): <!-- req:music-app-0228 -->
  best protocol fidelity (DHT/PEX/uTP), more moving parts to package.
- WebTorrent (MIT, JS): runs in Bun, WebRTC-first heritage — TCP peer <!-- req:music-app-0229 -->
  support in Node exists but tracker/DHT robustness trails aria2/
  libtorrent for arbitrary magnets. Client-side WebTorrent in the
  browser is a later option for client-resident downloads.
- Transmission daemon (GPL) — full client, heavier than needed. <!-- req:music-app-0230 -->

#### D15. Catalogue metadata providers <!-- req:music-app-0231 -->

- **Recommended: MusicBrainz primary** (open, recordings/releases/ <!-- req:music-app-0232 -->
  artists/URL relations incl. YouTube links, 1 req/s etiquette +
  cache) + **Discogs** (releases/credits, token) + **Deezer public
  API** (search/previews/charts, no key for basic) + **iTunes Search
  API** (catalogue breadth, artwork, 30s previews where terms allow).
  Merged + deduped by ISRC/MBID/title-duration; every field attributed
  to its provider. All hand-written REST clients (D9 pattern).
- TheAudioDB / Fanart.tv — artist imagery extras, optional keys. <!-- req:music-app-0233 -->

#### D16. Lyrics providers (catalogue level) <!-- req:music-app-0234 -->

- **Recommended: LRCLIB primary** (synced, free, D5) + **Genius** <!-- req:music-app-0235 -->
  (search/metadata/annotations via API; full-lyrics display only
  within Genius terms — link/embed where required) + Musixmatch
  optional (commercial terms, key). CZ/SK coverage checked in §9
  acceptance test; embedded/sidecar lyrics always win.

### 8. Slices (each: contract-first, smoke test, atomic commit) <!-- req:music-app-0236 -->

1. **Library + playback core** — both residencies from day one: <!-- req:music-app-0237 -->
   client-folder source (FSA handles + manifest scan + local playback)
   and server library (resumable upload + object store + range
   streaming, ffmpeg transcode fallback), unified source abstraction +
   locations + resolver, tracks/albums/artists, shell engine + mini
   player + panel browse, queue, playlists manual, favourites,
   history, client ⇄ server migration. Flips first parity boxes.
2. **Player polish** — gapless/crossfade, EQ, ReplayGain/loudness, <!-- req:music-app-0238 -->
   lyrics (embedded/LRCLIB, synced), now-playing fullscreen, Media
   Session, visualizers v1 (spectrum/waveform/WebGPU).
3. **Metadata power** — tag editor + batch + write-back, MusicBrainz/ <!-- req:music-app-0239 -->
   Cover Art enrichment, fingerprint dedupe, smart playlists, search
   filters/columns.
4. **Catalogue, acquisition & remote sources** — any-song catalogue <!-- req:music-app-0240 -->
   search (MusicBrainz/Discogs/Deezer/iTunes, diacritics-insensitive),
   lyrics (LRCLIB/Genius), free-provider stream/download (Jamendo/
   Archive/Audius), acquisition pipeline (paste magnet/YouTube link →
   quarantine → match → enrich → import to either residency), YouTube
   auto-match + embed location, radio (Radio Browser), podcasts RSS,
   Subsonic/Jellyfin/WebDAV/S3 sources, unified search.
5. **Stats & social** — dashboard, Wrapped, ListenBrainz/Last.fm, <!-- req:music-app-0241 -->
   profiles/follow, collaborative playlists, group session/Jam.
6. **Devices & offline** — handoff/remote control, DLNA, downloads/ <!-- req:music-app-0242 -->
   offline cache, phone sync endpoint.
7. **Analysis & DJ** — BPM/key/energy, automix, DJ decks/cues/loops, <!-- req:music-app-0243 -->
   stem separation/karaoke, mixtape/clip tools, projectM presets.

- `.dev/scripts/music-smoke.ts` per slice: scan fixture library (generated <!-- req:music-app-0244 -->
  tones/tags via ffmpeg), tag round-trip, playlist/smart-rule eval,
  queue ops, stream range + transcode profile, MCP tool projection.
- Headless: panel browse, play/pause/seek with test account, queue <!-- req:music-app-0245 -->
  persistence across reload, mini player after panel close.
- **Acceptance: catalogue search finds <!-- req:music-app-0246 -->
  Yzomandias** (Czech rapper) — searching `yzomandias` and the
  diacritics-folded variants returns the artist with discography
  (MusicBrainz/Discogs/Deezer/iTunes merged), a track page shows
  metadata + artwork + lyrics (LRCLIB/Genius), and YouTube source
  matching returns scored candidates for a known track with the
  official-channel upload ranked first. Same check for one SK artist.
  Provider responses fixture-cached in smoke so CI stays offline;
  live check run manually per slice.
- Parity boxes flip only after end-to-end verification; verify counts <!-- req:music-app-0247 -->
  `.agents/requirements/music.md` once added to its parity list (slice 1).
- Bundle budget: panel + visualizers lazy; shell initial JS unchanged. <!-- req:music-app-0248 -->

### 10. Risks / open questions for the maintainer <!-- req:music-app-0249 -->

- D1–D12 picks (recommendations above are the proposed defaults). <!-- req:music-app-0250 -->
- AcoustID + Last.fm + Jamendo API keys (free) — needed at slices 3–5, <!-- req:music-app-0251 -->
  stored in `.env`, never chat.
- ffmpeg build licence (LGPL vs GPL codecs) if Dockflow commercialises. <!-- req:music-app-0252 -->
- Library residency answered: client device <!-- req:music-app-0253 -->
  and/or server DB, both first-class (§2.1) — no single home folder
  assumed; each device registers its own client sources.
- Acquisition legality posture (§6.1): attestation copy, seeding <!-- req:music-app-0254 -->
  default off, YouTube Data API key (optional; ytsearch fallback).
- Multi-room sync and Chromecast are the least certain parity items; <!-- req:music-app-0255 -->
  DLNA + handoff cover most real use first.
