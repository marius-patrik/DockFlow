# Video player — umbrella contract (VLC parity) <!-- req:video-player-0001 -->

Status: implemented in slices; this file is the umbrella module <!-- req:video-player-0002 -->
contract code links to. Parity state and open clauses live in the
owning checklist [video.md](video.md) (measured 382/474 checked,
92 open at conversion; parity deferred behind the client-working
freeze). Slice contracts with their own files are not repeated
here: [video-cast-dlna.md](video-cast-dlna.md),
[video-disc-navigation.md](video-disc-navigation.md),
[video-extensions-control.md](video-extensions-control.md),
[video-sout-watch.md](video-sout-watch.md). Where this umbrella and
a slice file differ, the slice file is the exact contract for its
module.

Server-processing rule: the server probes, remuxes, transcodes and <!-- req:video-player-0003 -->
converts subtitles; the client is a playback surface + input — the
server decides and prepares every byte the client decodes.

Chosen stack, as built: **Shaka Player 5.4** (HLS + DASH through one <!-- req:video-player-0004 -->
API, multi-DRM/EME where the client CDM allows, offline IndexedDB
storage, LL-HLS, CEA-608/708; lazy panel chunk contains its size),
**JASSUB 2.5** (libass WASM/WebGL ASS rendering with embedded fonts
and karaoke; WebVTT conversion is the text-track fallback, bitmap
subtitles burn in server-side), **system ffmpeg/ffprobe subprocess**
(binary path env-configurable via `DOCKFLOW_FFMPEG`/
`DOCKFLOW_FFPROBE`, so a pinned jellyfin-ffmpeg drops in when a GPU
host exists; no npm ffmpeg wrapper, typed argv builder is ours).
Ops requirement (tracked with decision D2 in #1707): reinstalling
system ffmpeg on VM replacement must enter
`.dev/ops/ensure-stack.sh`, so a rebuilt host restores the media
engine instead of silently losing transcode/probe.
CPU encode is the assumption: realtime 4K HEVC transcode is not
assumed, and the ladder + segment cache exist because of this.

## Panel contract <!-- req:video-player-0005 -->

- Panel id `video` (lazy chunk, titleKey `video`, i18n EN/CS/SK, <!-- req:video-player-0006 -->
  heavy-panel prefetch policy). Display name **Video**; the parity
  target VLC stays in docs.
- One panel instance per open source, per-file tab pattern <!-- req:video-player-0007 -->
  `video:<sourceId>`; a bare `video` panel is the library/queue home
  (continue watching, library, playlists, recent, open URL).
- File-type routing: video extensions plus playlist/disc types <!-- req:video-player-0008 -->
  (`.mp4 .m4v .mov .mkv .webm .avi .ts .m2ts .mts .mpg .mpeg .vob
  .flv .wmv .asf .ogv .3gp .mxf .dv .gif .webp .m3u .m3u8 .pls
  .xspf .iso`) route to Video from Explorer, omnibar, drag-drop and
  clipboard paste; ffprobe sniffing wins over extension; "Open
  with" lists Video for every routable type. Opening a
  folder/playlist creates a queue session. Audio-only extensions
  are shared with the Music panel: both panels appear in "Open
  with", audio-only files currently play in Video with
  visualisation/cover art, and which panel is the routing-table
  default for audio-only files is an open maintainer decision
  tracked in #289 (shared routing table decides; the decision,
  once made, is recorded here and in `music-app.md`).
- Global toolbar (no secondary headers in panel): panel actions <!-- req:video-player-0009 -->
  Open, Open URL, Play/Pause, Stop, Previous/Next, Loop, Shuffle,
  Fullscreen, PiP, Snapshot, Record, Cast submenu; focused-target
  actions for the playing item (tracks, rate, A–B loop, go-to-time,
  effects), playlist item and library item. Transport is also an
  in-panel bottom overlay (content, auto-hiding in fullscreen) —
  the toolbar mirrors, never duplicates state.
- Context-menu target types `video-surface`, `video-item`, <!-- req:video-player-0010 -->
  `video-chapter`, `video-bookmark`, customisable through
  `general.contextMenu`. Omnibar carries menu entries and fuzzy
  search over library titles, playlists, chapters, recent.
  Keybindings: VLC defaults registered under namespace `video.*`,
  rebindable, conflict-checked; single-key bindings active only
  while the video panel has focus and no text field is editing; OS
  media keys via Media Session. Status contributions: codec/
  resolution/fps, pipeline kind + rung, bitrate, buffer health,
  dropped frames, rate, recording state.
- Settings section `video` (schema-driven `video.*` keys mirroring <!-- req:video-player-0011 -->
  the VLC preference areas, profile `video.json` layers).
  Playlists, bookmarks, watch state, per-file state, EQ/filter
  presets and convert profiles persist per account: localStorage
  cache + Postgres.

## Media model (server) <!-- req:video-player-0012 -->

<!-- req:video-player-0013 -->

```ts
type MediaSource =
  | { kind: 'file'; path: string }              // workspace/host path, host-access gated
  | { kind: 'url'; url: string; headers?: Record<string,string> }
  | { kind: 'library'; itemId: string }
  | { kind: 'disc'; imagePath?: string; drive?: string }
  | { kind: 'capture'; device: string }
  | { kind: 'queue'; items: MediaSource[] };    // playlist session

interface ProbeResult {           // ffprobe, cached by (path,mtime,size) or URL hash
  container: string; durationSec: number | null; bitrate: number | null;
  streams: StreamInfo[]; chapters: Chapter[]; tags: Record<string,string>;
  attachments: AttachmentInfo[];  // MKV fonts/cover
}
interface StreamInfo {
  index: number; kind: 'video'|'audio'|'subtitle'|'attachment'|'data';
  codec: string; profile?: string; level?: string;
  width?: number; height?: number; fps?: number; pixFmt?: string;
  bitDepth?: number; colorSpace?: string; colorTransfer?: string; // PQ/HLG
  hdr?: { format: 'hdr10'|'hdr10+'|'hlg'|'dolby-vision'; maxCll?: number };
  channels?: number; channelLayout?: string; sampleRate?: number;
  language?: string; title?: string; isDefault: boolean; isForced: boolean;
  attachedPic?: boolean;
}
interface PlaybackSession {       // server state of record
  id: string; userId: string; source: MediaSource; probe: ProbeResult;
  pipeline: PipelineDecision;
  positionSec: number; rate: number; volume: number; muted: boolean;
  audioStream: number | null; subtitleStreams: number[]; // dual subs
  audioDelayMs: number; subtitleDelayMs: number;
  queue: QueueItem[]; queueIndex: number; loop: 'off'|'one'|'all'; shuffle: boolean;
  state: 'idle'|'probing'|'buffering'|'playing'|'paused'|'ended'|'error';
  updatedAt: string;
}
interface PipelineDecision {
  kind: 'direct' | 'remux' | 'transcode' | 'audio-transcode' | 'burn-in';
  reason: string;                 // human-readable, shown in status/info
  renditions: Rendition[];        // ladder for transcode, single for direct/remux
  subtitleMode: 'native-vtt' | 'ass-client' | 'burn-in' | 'none';
}
interface Rendition {
  id: string; width: number; height: number; videoBitrate: number;
  audioBitrate: number; codec: string; // e.g. avc1.640028,mp4a.40.2
}
```

Per-account Postgres tables (`packages/client/src/db/tables/video-*.ts`): <!-- req:video-player-0014 -->
`video_library_items` (path, parsed title/year/season/episode,
watched, rating, playCount, lastPosition, poster ref),
`video_playlists` + `video_playlist_items`, `video_bookmarks`.
Internal tables stay hidden from the Database panel by default.
Server caches under `data/video-cache/` (probe, thumbs, storyboard,
segments, subs, posters), content-keyed, LRU with per-account quota
+ global ceiling, prune policy in settings. <!-- req:video-player-0015 -->

## API contract <!-- req:video-player-0016 -->

tRPC router `video` (`packages/server/src/video.ts` plus the <!-- req:video-player-0017 -->
`packages/server/src/video-*.ts` procedure modules), session-gated
and owner-scoped; every procedure auto-projects as an MCP tool.
Sessions: open (source + client capabilities → session + pipeline +
stream URLs), session state/heartbeat, close, transport control.
Library, playlists/queue, tracks/subs, convert/record/stream-out
jobs, probe and capabilities follow the same pattern; the exact
procedure names per slice are in the slice inventory below and the
slice files. Host-access gating (`hostProcedure`): local file
sources, library folders, recording/convert output paths,
stream-out, DLNA serve, metadata write-back, capture devices, disc
drives. URL sources pass the SSRF guard. Destructive MCP calls go
through the existing confirmation gates.

Streaming endpoints (plain HTTP, range/segment semantics): <!-- req:video-player-0018 -->
`GET /api/video/stream` (Range direct play), `/api/video/hls`
(ffmpeg fMP4 segment cache under `data/video-cache/`),
`/api/video/sub` (WebVTT conversion + ASS extraction), thumbnail/
storyboard JPEGs from cache, tokenised sout and DLNA surfaces
([video-sout-watch.md](video-sout-watch.md),
[video-cast-dlna.md](video-cast-dlna.md)). All endpoints: auth
cookie or signed expiring token bound to account+session,
per-account scoping, rate/size caps, no directory listing, ids
never client-supplied paths.

## Client rendering <!-- req:video-player-0019 -->

- `<video>` element + Shaka/MSE: direct play sets `src`; <!-- req:video-player-0020 -->
  remux/transcode attaches HLS/DASH via MSE; native HLS on Safari.
  Controls are Dockflow chrome (custom overlay, theme vars, motion
  tokens, 2px focus ring) — never native browser controls.
- Subtitles: native `<track>` WebVTT for text tracks; ASS via the <!-- req:video-player-0021 -->
  JASSUB overlay; burn-in arrives already in the video. Dual
  subtitles are two tracks/overlays with independent styling.
- Overlays: OSD, buffering, storyboard seek preview, effects <!-- req:video-player-0022 -->
  before/after, ambient/theatre chrome — vector/React only.
- Client reports capabilities once per open (`canPlayType` matrix, <!-- req:video-player-0023 -->
  `MediaSource.isTypeSupported`, display size/DPR, HDR display
  hint, max decode resolution); the server decides the pipeline
  from this. Position heartbeat every 5 s + on pause/seek/close;
  server state wins on conflict.

## Server pipeline — direct / remux / transcode <!-- req:video-player-0024 -->

Decision matrix (server, per session, from probe + capabilities): <!-- req:video-player-0025 -->

1. **Direct play** — container + video + audio codecs all <!-- req:video-player-0026 -->
   client-decodable, subtitle mode satisfiable: serve the file with
   Range. Zero CPU.
2. **Remux** — codecs decodable, container not: `ffmpeg -c copy` to <!-- req:video-player-0027 -->
   fragmented MP4/HLS segments on demand. Near-zero CPU; seek
   restarts the segmenter at a keyframe ≤ target. Audio/subtitle
   track selection is free here.
3. **Audio transcode** — video decodable, audio not (DTS/TrueHD/ <!-- req:video-player-0028 -->
   FLAC in MKV): copy video, encode AAC/Opus. Cheap.
4. **Transcode** — video not decodable (HEVC on non-Safari, Hi10P, <!-- req:video-player-0029 -->
   MPEG-2, VC-1, ProRes…) or effects/burn-in/deinterlace requested:
   encode ladder. Expensive; job-managed, cached.
5. **Burn-in** — bitmap subtitles (PGS/VobSub/DVB) or ASS with the <!-- req:video-player-0030 -->
   client renderer unavailable: transcode with subtitle filter,
   stated in UI.

Ladder + encoder policy: rungs capped by source (1080p/8 Mb/s, <!-- req:video-player-0031 -->
720p/4, 480p/1.5, 360p/0.8 H.264 + AAC; ABR ladder 1080–240 with
master playlist + quality menu); libx264 `veryfast` default,
`faster` under load, CRF 20–23 + maxrate caps; two-pass only for
convert jobs, never live. 4 s fMP4 segments, keyframe-aligned
across rungs, encode-ahead window then pause, seek kills + restarts
at the target segment. Segment cache keyed by (source hash, rung,
segment, filter-chain hash), LRU quota. Global encoder slots
(default 2), fair queue, per-account cap, queue position shown
honestly. HDR sources tone-map to SDR (zscale + tonemap) for SDR
clients; HDR passthrough only when client + display claim decode,
stated per session. Deinterlace/effects/adjustments are filter
insertions; live changes restart the pipeline at position.

Latency tiers: tier 0 server-authoritative decisions (probe, <!-- req:video-player-0032 -->
pipeline, track lists, library, jobs, watch state); tier 1 client
decode of the server-prepared stream (rendering, not processing of
record); tier 2 client-only presentation (volume, rate, subtitle
styling, aspect/crop display transform, PiP/fullscreen) — none
alters media of record, and snapshot/convert re-apply settings
server-side. Offline: direct-play files can cache via service
worker; transcode sessions require the server, stated not hidden.

Honest performance envelope: direct/remux/audio-transcode start <!-- req:video-player-0033 -->
< 1 s with unlimited practical concurrency; 1080p transcode is
~realtime per slot and not guaranteed under parallel load, so the
ladder starts lower and steps up, pre-transcode is offered for
library items, and the segment cache makes second play free. 4K
HEVC → 1080p is slower than realtime here and the UI says so.

## Subtitles pipeline <!-- req:video-player-0034 -->

Text tracks (SRT/mov_text/ASS/VTT) extract + convert server-side: <!-- req:video-player-0035 -->
SRT/VTT → WebVTT native track; ASS/SSA → raw to the JASSUB renderer
for full styling, WebVTT conversion as fallback with styling loss
stated. Bitmap tracks (PGS/VobSub/DVB) take the burn-in path.
External files upload/auto-match by filename; charset detection is
server-side; delay/fps resync applies server-side to served VTT.
Subtitle download providers are key-gated and opt-in (per-user keys
in Keychain); embedded/folder subtitles work offline and private by
default.

## Security <!-- req:video-player-0036 -->

- SSRF guard on all server URL fetching (stream, subtitle, poster): <!-- req:video-player-0037 -->
  private/link-local/metadata ranges blocked, redirect
  re-validation, credential stripping cross-origin, streaming size
  caps. LAN stream sources (RTSP cameras, DLNA) are a host-access
  explicit allowlist, never default; metadata/link-local never.
- ffmpeg worker isolation: subprocess with CPU/memory/time/output <!-- req:video-player-0038 -->
  caps, no network except the one validated source, argv-only (no
  shell), protocol whitelist per source kind; filter graphs built
  from typed parameters only.
- Signed stream URLs expire (default 6 h), bound to account+ <!-- req:video-player-0039 -->
  session; sout/DLNA tokens revocable (DLNA token random 192-bit,
  per-account, host-gated create); credentials in URLs redacted in
  logs/UI and refused in renderer media URLs.
- Host-access flag gates everything touching host files/devices; <!-- req:video-player-0040 -->
  registration-open accounts get URL playback + own uploads only.

## Hard limits (stated plainly, in-app) <!-- req:video-player-0041 -->

- **DRM**: Widevine/FairPlay/PlayReady content cannot be played by <!-- req:video-player-0042 -->
  a server-transcode pipeline — EME requires the CDM in the client
  and forbids the server touching decoded frames. Dockflow plays
  DRM-free media; EME passthrough is documented in-app with a live
  client probe verdict.
- **Dolby Vision / Atmos / DTS:X**: proprietary; DV profile 5 has no <!-- req:video-player-0043 -->
  open decoder path to correct colour, Atmos object audio decodes
  to the channel bed at best. HDR10/HLG + TrueHD/DTS-HD core are the
  honest ceiling; per-file status shows in the info dialog.
- **Blu-ray/DVD**: AACS/CSS keys and BD-J menus are licensed tech; <!-- req:video-player-0044 -->
  unencrypted/ISO structures play, commercial encrypted discs are
  status-documented, not silently broken. No key circumvention
  ships.
- **Codec patents/licences**: H.264/HEVC/AAC encode carries <!-- req:video-player-0045 -->
  patent-pool terms; system ffmpeg is a GPL build (x264/x265).
  Subprocess use on a self-hosted instance is the current posture;
  commercial distribution needs licence review before shipping
  binaries.
- **CPU ceiling**: no GPU assumed; 4K and multi-stream transcode <!-- req:video-player-0046 -->
  are queue/pre-transcode territory until a GPU host or native path
  exists. Hardware-encoder status reports compiled vs usable
  honestly ([video-sout-watch.md](video-sout-watch.md)).
- **Browser decode variance**: HEVC/AV1/Opus support differs per <!-- req:video-player-0047 -->
  browser/OS; capability probe + transcode fallback hides it at CPU
  cost.
- **Cast**: Chromecast needs a registered app + HTTPS origin; <!-- req:video-player-0048 -->
  tailnet-only deployment may block it. DLNA/UPnP is the full
  control path; AirPlay is picker-only
  ([video-cast-dlna.md](video-cast-dlna.md)).

## Implemented slice inventory (contracts without their own file) <!-- req:video-player-0049 -->

- **Slice 1 — player core**: panel `video` (Shaka playback, <!-- req:video-player-0050 -->
  transport overlay, global-toolbar actions, subtitle menu with
  JASSUB ASS + native WebVTT, rate, PiP, fullscreen, position
  heartbeat), server `video.*` (capabilities/probe/open/session/
  state/close, host-gated file sources), HTTP `/api/video/stream`,
  `/api/video/hls`, `/api/video/sub`.
- **Slice 2 — transcode + ladder**: ABR ladder 1080–240 + master <!-- req:video-player-0051 -->
  playlist + quality menu, burn-in bitmap/text subtitles,
  deinterlace bwdif/yadif/w3fdif, eq/hue adjustments via server
  filter chain, audio-track switching, snapshot, storyboard seek
  preview, chapter markers/menu.
- **Slice 3 — library**: library scan + filename parse, playlists <!-- req:video-player-0052 -->
  manual/smart/M3U, watch state/continue watching, bookmarks,
  stats. Pure logic `packages/client/src/lib/video-library.ts`.
- **Slice 4 — convert/record/sout core**: convert profiles incl. <!-- req:video-player-0053 -->
  custom API profiles, batch queue of 2 encoder slots with
  progress/log-tail/cancel, trim/split-by-chapters/merge with
  re-encode fallback/extract audio-subs-frames, text-subtitle
  burn-in + watermark, loudnorm + two-pass; realtime record
  copy/transcode with split + scheduled recording; stream-out
  tokenised HLS with tee-to-file and RTMP/SRT/UDP/RTP push; Convert·
  Record·Stream section + job list. Jobs/schedules are in-memory:
  survive panel close, not API restart. Depth:
  [video-sout-watch.md](video-sout-watch.md).
- **Slice 5 — network breadth**: HLS/DASH/progressive direct, <!-- req:video-player-0054 -->
  RTSP/RTMP/SRT/RTP/FTP/WebDAV/radio relay to HLS, podcast +
  Icecast.
- **Slice 6 — disc + capture**: DVD/Blu-ray/VCD/SVCD/audio-CD <!-- req:video-player-0055 -->
  classification, ISO9660/Joliet parsing server-side without
  mounting, title/track extraction stream-copy, CUE track split to
  FLAC + freedb lookup, CSS/AACS/BD+ status plain, drive
  enumeration/eject; browser camera/screen/mic preview + level
  meter + record upload, server V4L2/ALSA/x11grab/AVFoundation/
  gdigrab/dshow capture to live HLS remuxed to file on stop, capture
  profiles. Disc navigation depth:
  [video-disc-navigation.md](video-disc-navigation.md).
- **Slice 7 — and-more core**: transcript + spoken-word search from <!-- req:video-player-0056 -->
  text subtitle tracks with click-to-seek, dual-subtitle cue data,
  scene-detection chapter index, skip intro/credits, EBU R128
  loudness scan, dialogue-enhancement filter builder, clip
  GIF/WebP/MP4 export with caption, storage usage + cache-only
  prune, duplicate/quality-upgrade detection, private playback
  analytics, ambient colour bleed, theatre mode; More sidebar
  section.
- **Slice 8 — open/sources (§1)**: workspace file/folder picker, <!-- req:video-player-0057 -->
  folder + playlist (M3U/PLS/XSPF/ASX/WPL/CUE) resolution into a
  queue, enqueue vs replace, panel drag-drop + paste classification
  incl. magnet status, recent media pin/remove/clear/search,
  open-with start/end/rate/external subtitle/open-paused,
  inspectSource health (zero-byte/corrupt/encrypted/no-streams).
- **Slice 9 — playback controls + seeking (§5/§6)**: transport bar, <!-- req:video-player-0058 -->
  hold-to-scrub jump buttons, configurable jumps, chapter-aware
  prev/next, frame stepping at probe fps, rate presets 0.1–31.25× +
  fine steps + pitch toggle, time display + ms, go-to-time, A–B
  loop with repeat count, buffered-range bar, OSD, VLC hotkeys +
  Media Session, per-file rate/volume/mute/delay remembered, server
  audio-delay sync, subtitle delay + fps resync, end-of-media
  behaviour, mid-stream retry with backoff at position, audio-only
  display toggle. Pure logic
  `packages/client/src/lib/video-playback.ts`.
- **Slice 10 — subtitles (§7)**: the subtitles pipeline above. <!-- req:video-player-0059 -->
- **Slice 11 — display & adjustments (§8) + window (§9)**: <!-- req:video-player-0060 -->
  client-live aspect/crop/zoom+pan/fit/rotate/flip with hotkeys,
  server effect chain, logo/marquee/timecode/scope overlays, VLC
  deinterlace modes as ffmpeg equivalents, detelecine,
  fps/minterpolate, HDR tone-map curves, colour-space conversion,
  global/per-file persistence + reset; fullscreen/PiP/mini/minimal,
  wake lock, pause-when-hidden vs background playback, tab title,
  cursor/controls auto-hide, touch gestures. Pure logic
  `packages/client/src/lib/video-display.ts`;
  `video.displayCatalogue`.
- **Slice 12 — audio output & effects (§10)**: ordered server `-af` <!-- req:video-player-0061 -->
  chain (loudnorm targets, 10-band EQ + presets + preamp,
  compressor/night presets, spatial widen/mono/reverse/bs2b
  crossfeed/binaural, rubberband pitch, karaoke centre cut,
  dialogue stage, ReplayGain with peak cap, resample last),
  reorderable stages + bypass, global/per-file persistence,
  audio-transcode pipeline when the chain is non-default;
  `video.audioCatalogue`, `video.replayGainScan`; client
  output-device `setSinkId`, spectrum/scope/VU/cover visualisation
  overlay (same-origin only), queue crossfade fades + gapless
  preload. Future remainder (tracked in #1708): true HRTF
  headphone virtualisation beyond the bs2b crossfeed/binaural
  status above (the music spatial/HRTF item in #1698 is separate).
- **Slice 13 — playlist & queue (§11) + chapters/bookmarks (§14)**: <!-- req:video-player-0062 -->
  virtualised playlist table with column sort/filter, drag-reorder,
  duplicates, dead-entry + duplicate clean, metadata edit, M3U/XSPF
  export + M3U/PLS/XSPF/ASX/WPL/CUE import, seeded shuffle; play
  queue distinct from playlists; chapter menu + timeline markers;
  bookmark rename + JSON export/import, Postgres-synced;
  `video.playlist*`, `video.queuePlan`, `video.bookmark*`.
- **Slice 14 — library views (§12) + metadata (§13)**: <!-- req:video-player-0063 -->
  movies/shows/music-videos/other classification, season grouping
  with missing episodes, collections, duplicate detection, grid/list
  browse with filters, embedded + folder poster art, cached server
  thumbnails, media-information readout over a rich probe, tag
  write-back, cover/attachment extract, SHA-256 verify, library JSON
  export/import + rebuild, playback-statistics engine;
  `video.libraryViews`, `video.libraryBrowse`, `video.posterArt`,
  `video.thumbnail`, `video.mediaInfo`, `video.editTags`,
  `video.extractAttachment`, `video.checksum`,
  `video.playbackStatistics`, `video.libraryExport/Import/Rebuild`.
- **Slice 15 — network remainder (§15) + frame handling (§16)**: <!-- req:video-player-0064 -->
  manual HLS quality override/cap, digest+basic auth probe,
  advanced-open UI, proxy, cache/reconnect settings + plan, SAP/SDP
  sessions, page-URL yt-dlp format extraction, UPnP/DLNA browse,
  renderer status; cadence analysis (auto-deinterlace, field-order/
  double-rate/decimation filter chain, drop/dup + A/V sync policy,
  refresh judder, VFR + TS recovery);
  `video.streamingCatalogue/qualitySelect/cachePolicy/digestProbe/
  sapParse/pageUrlProbe/upnpBrowse/frameAnalysis`.
- **Slice 16 — preferences (§17)**: 48-knob typed catalogue over all <!-- req:video-player-0065 -->
  eight VLC preference areas as canonical `video.*` settings keys,
  Settings → Video + panel Preferences with simple/advanced
  searchable tree, per-area/all reset with confirmation, versioned
  JSON import/export, diff vs stock, profile `video.json` layers,
  mouse-wheel action/step + snapshot format/pattern wired,
  language-order ranking + filename-pattern engines;
  `video.preferencesCatalogue/Validate/Reset/Export/Import/Search`.
  Future remainder (tracked in #1710): playback consumption of the
  remaining preference defaults (EQ, language, cache and
  stream-chain defaults) — a preference that changes nothing in
  playback is a dead setting, so each default either wires into
  playback or is explicitly reclassified.
- **Slice 17 — snapshot & frame capture (§18)**: PNG/JPEG snapshot <!-- req:video-player-0066 -->
  with subtitles/adjustments/crop toggles, original vs display
  resolution, sequential naming into a workspace save folder (shared
  path guard, never overwrites), copy frame to system + Dockflow
  clipboard, burst/every-N-seconds/scene-change extraction capped at
  120 frames, preview gallery. Pure logic
  `packages/client/src/lib/video-snapshot.ts`;
  `video.snapshotCatalogue/snapshot/frameExtraction`.
- **Slice 18 — recording/timeshift (§19) + convert remainder <!-- req:video-player-0067 -->
  (§20)**: rolling MPEG-TS timeshift ring with behind-live clamp +
  buffered-range export, recording directory/pattern wired into
  record/schedule/export, convert dialog with custom-profile editor
  (shared container/codec validation), logo overlay + bitmap-
  subtitle burn-in via filter_complex. Pure logic
  `packages/client/src/lib/video-recording.ts`;
  `video.timeshiftStart/Status/Stop/Export/recordingNamePreview/
  customProfileValidate`.
- **Slices 19–20**: [video-sout-watch.md](video-sout-watch.md), <!-- req:video-player-0068 -->
  [video-cast-dlna.md](video-cast-dlna.md).
- **Slices 21–22**: [video-extensions-control.md](video-extensions-control.md), <!-- req:video-player-0069 -->
  [video-disc-navigation.md](video-disc-navigation.md).
- **Slice 27 — hard limits (§30)**: Hard limits sidebar section <!-- req:video-player-0070 -->
  states all 8 limits with live client probe (EME key systems,
  MediaCapabilities hardware decode) + workaround;
  `video.hardLimitsCatalogue/Assess`. Proprietary decode itself
  remains unavailable as stated.
- **Slice 28 — server pipeline (§31)**: 15-entry catalogue + <!-- req:video-player-0071 -->
  decision/cache/queue/range/watch-merge engine, probe cache +
  conditional Range wired in server, Server pipeline sidebar
  section, `video.pipeline*` incl. HMAC signed URLs.
- **Slice 29/35 — and more (§32)**: continue-watching home row, <!-- req:video-player-0072 -->
  storage prune policies, multi-view/theatre/profile-defaults/
  release-calendar/HDR depth
  (`packages/client/src/lib/video-and-more.ts`), And more sidebar
  section, `video.more*`.
- **Slice 30 — menus (§33)**: Menus sidebar section, 8-menu <!-- req:video-player-0073 -->
  catalogue (`packages/client/src/lib/video-menus.ts`),
  `video.menusCatalogue/menusEvaluate`, disabled items state why.
- **Slice 31 — effects & filters (§34)**: Effects sidebar section, <!-- req:video-player-0074 -->
  catalogue (`packages/client/src/lib/video-effects.ts`), chain
  editor + presets + CPU cost, threshold, channel matrix, live
  adjustments, `video.effects*`.
- **Slice 32 — encoding/muxing matrix (§35)**: catalogue <!-- req:video-player-0075 -->
  (`packages/client/src/lib/video-encoding.ts`), advanced options
  in convert dialog, `video.encodingCatalogue/jobRetry`.
- **Slice 33 — access modules (§36)**: catalogue <!-- req:video-player-0076 -->
  (`packages/client/src/lib/video-access.ts`), classifier, human
  error mapping + action buttons, Access sidebar section,
  `video.access*`.
- **Slice 34 — multi-window/session/state (§37)**: engine <!-- req:video-player-0077 -->
  (`packages/client/src/lib/video-session.ts`), Session sidebar
  section, `video.session*`.
- **Slice 37 — containers & formats (§2)**: pure <!-- req:video-player-0078 -->
  `packages/client/src/lib/video-containers.ts` catalogue of every
  container family (ISO BMFF, Matroska, WebM, AVI, MPEG-TS/PS,
  FLV/F4V + SWF status, ASF/WMV/WTV, Ogg, RealMedia, 3GP/GXF/MXF/DV,
  raw elementary, animated GIF/WebP/APNG, image sequences,
  audio-only, playlist containers, HLS, DASH, Smooth Streaming +
  torrent/magnet status, archives, ISO disc images);
  `classifyContainer` (probe sniffing wins over extension, with the
  `matroska,webm` and `mov,mp4,...,3gp` ambiguities disambiguated
  by extension), `containerPlan` (one action + repairs + warnings;
  the server pipeline still makes the final codec decision),
  `imageSequencePlan`, `animatedImagePlan`;
  `video.containersCatalogue/containerClassify/containerPlan/
  containerImageSequence/containerAnimated`; Containers sidebar
  section. Status-only families state status + workaround in-app.
- **Slice 38 — video codecs (§3)**: pure <!-- req:video-player-0079 -->
  `packages/client/src/lib/video-codecs.ts` catalogue of every codec
  family (H.264 incl. Hi10P, HEVC, AV1/VP9/VP8, MPEG-4 Part 2/
  MPEG-2/MPEG-1/H.263, VC-1/WMV + RealVideo status, Theora, Dirac,
  ProRes, DNxHD/DNxHR, CineForm, FFV1, MJPEG, JPEG 2000, HuffYUV/
  Ut Video/Lagarith status, Flash Screen Video / Sorenson Spark
  status) with ffprobe tokens, profiles, bit depths, client-direct
  expectation and server transcode route; `classifyVideoCodec`
  (bit depth/chroma/alpha from pixel format, never refuses an
  unknown codec), `videoCodecPlan` (one action + reasons/warnings:
  Hi10P and 10/12-bit transcode, HDR10/HDR10+/HLG/Dolby Vision,
  BT.601/709/2020, 4K/8K and high-frame-rate ladder caps, anamorphic
  SAR/DAR, interlaced deinterlace handoff, 3D display modes, alpha
  route, rotation), `hdrPlan`, `displayGeometryPlan`;
  `video.codecsCatalogue/codecClassify/codecPlan/codecHdr/
  codecGeometry`; Codecs sidebar section.
- **Slice 39 — audio codecs & tracks (§4)**: pure <!-- req:video-player-0080 -->
  `packages/client/src/lib/video-audio-codecs.ts` catalogue (AAC
  LC/HE-AAC v1/v2, MP3, MP2, Opus, Vorbis, FLAC, ALAC, AC-3, E-AC-3,
  DTS/DTS-HD MA/DTS:X status, TrueHD/Atmos status, PCM, ADPCM,
  WMA/WMA Pro, RealAudio status, AMR-NB/WB, GSM, Speex) with ffprobe
  tokens, profiles, lossless/object-based flags, client-direct
  expectation and transcode route; `classifyAudioCodec`,
  `audioCodecPlan` (one action + reasons/warnings: channel layout +
  downmix coefficients, sample-rate/bit-depth, object-audio core
  fallback, bitstream-passthrough status), `channelLayoutPlan`,
  `selectAudioTrack`, `formatAudioTrackLabel`, `externalAudioPlan`,
  `replayGainPlan`. Audio-track disable wires for real:
  `audioStream: -1` sentinel, pipeline never direct, ffmpeg maps no
  audio. `video.audioCodecsCatalogue/audioCodecClassify/
  audioCodecPlan/audioChannelLayout/audioTrackSelect/
  audioExternalPlan/audioReplayGainPlan`; Audio codecs sidebar
  section.
- **Chapters depth (§14 + §13 chapters list)**: pure <!-- req:video-player-0081 -->
  `packages/client/src/lib/video-chapters.ts` — chapter
  normalisation (sort, clamp, dedupe, end-filling, issue report),
  navigation, dedicated chapter hotkey catalogue with conflict
  readout, manual skip-marker editing (manual-wins merge, JSON
  export/import), combined scene index, MKV edition selection and
  ordered-chapter virtual timelines, ffmetadata/WebVTT chapter
  export + ffmetadata import + search; `video.chapters*`; Chapters
  sidebar section.

## Honest limits <!-- req:video-player-0082 -->

Convert/record/sout jobs, watch rooms and DLNA share tokens are <!-- req:video-player-0083 -->
in-memory server state: they survive panel close, not API restart.
Status-only codec/container families (SWF, Smooth Streaming,
torrent/magnet, RealVideo, DTS:X, Atmos object audio) state their
status and workaround in-app; the catalogue entry is not a decode
claim. Mid-playback audio-track switching reopens the session at
position. Where a slice surface is a decision/plan layer over an
existing transport, its inventory entry says so.
