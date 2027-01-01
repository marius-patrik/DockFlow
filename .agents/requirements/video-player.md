# Video player — umbrella contract (VLC parity) <!-- req:video-player-0001 -->

Status: implemented in slices; this file is the umbrella module <!-- req:video-player-0002 -->
contract code links to. Parity state and open clauses live in the
owning checklist [video.md](video.md) (measured 382/
 at conversion; parity deferred behind the client-working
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

## Preserved contract detail (former plan: video-player.md; disposition: preserved) <!-- req:video-player-0084 -->

Contract detail from the former plan that the rows above do not carry <!-- req:video-player-0085 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Video Player (VLC Parity) — Plan + Contract <!-- req:video-player-0086 -->

Status: **chapters depth implemented** (parity §14 + §13 chapters list, 382/474 parity, <!-- req:video-player-0087 -->
built on slice 38 tip, rebased onto dev after slices 38+39 landed): pure
`packages/client/src/lib/video-chapters.ts` owns chapter normalisation (sort, clamp,
dedupe, end-filling, overlap/gap/untitled issue report), navigation
(current/previous-restart/next, in-chapter progress, menu entries with
formatted times), the dedicated chapter hotkey catalogue with conflict
readout, manual skip-marker editing (upsert/remove, manual-wins merge
over chapter/heuristic markers, JSON export/import), the combined
scene index (authored chapters + scene cuts + thumbnail schedule), MKV
edition selection and ordered-chapter virtual timelines (segment-UID
resolution, missing-segment gaps, virtual→source position mapping),
and ffmetadata/WebVTT chapter export + ffmetadata import + search.
Server `video.chapters*` procedures auto-project to MCP; a Chapters
sidebar section renders the menu, navigation, skip-marker editor,
scene index and edition readout with EN/CS/SK strings. Honest
partials stay partial: ordered-chapter segment-linking playback
transport, DVD menu program execution, audio-fingerprint skip
detection. No new dependencies; no profile special cases.
Status: **slice 39 implemented** (audio codecs & tracks §4, stacked on
slice 38; 378/474 parity): pure `packages/client/src/lib/video-audio-codecs.ts`
is the single catalogue of every §4 audio codec family (AAC LC/HE-AAC
v1/v2, MP3, MP2, Opus, Vorbis, FLAC, ALAC, AC-3, E-AC-3, DTS/DTS-HD
MA/DTS:X status, TrueHD/Atmos status, PCM, ADPCM, WMA/WMA Pro,
RealAudio status, AMR-NB/WB, GSM, Speex), each with ffprobe
`codec_name` tokens, profiles, lossless/object-based flags,
client-direct expectation and server transcode route.
`classifyAudioCodec({codecName, profile, sampleFmt})` derives bit
depth/float from the sample format and never refuses an unknown codec.
`audioCodecPlan(...)` returns one action (`direct|transcode|status|
probe|disabled`) plus reasons/warnings covering channel layout +
stereo/headphone downmix coefficients, sample-rate/bit-depth handling
(8-192 kHz, 16/24/32/float), object-audio (Atmos/DTS:X) core fallback,
and bitstream-passthrough status (browser/Tauri, §30).
`channelLayoutPlan`, `selectAudioTrack` (language-preference order,
default/forced rules, disable), `formatAudioTrackLabel`
(language/title/codec/channels), `externalAudioPlan` (dub/commentary
delay clamp + ffmpeg filter) and `replayGainPlan` (track/album,
peak-capped, §10/§12) are the pure sub-decisions. Audio-track disable
wires for real: `audioStream: -1` sentinel, pipeline never direct,
ffmpeg maps no audio, toolbar gains a None entry. Server procedures
`video.audioCodecsCatalogue/audioCodecClassify/audioCodecPlan/
audioChannelLayout/audioTrackSelect/audioExternalPlan/
audioReplayGainPlan` auto-project to MCP; an Audio codecs sidebar
section renders catalogue + classify/plan/track-selection readouts
with EN/CS/SK strings. Honest partials stay partial: mid-playback
switch reopens the session at position (no seek loss, brief restart),
external-audio file load transport. No new dependencies; no profile

Status: **slice 38 implemented** (video codecs §3, stacked on slice 37; <!-- req:video-player-0088 -->
367/474 parity): pure `packages/client/src/lib/video-codecs.ts` is the single
catalogue of every §3 video codec family (H.264 incl. Hi10P, HEVC,
AV1/VP9/VP8, MPEG-4 Part 2/MPEG-2/MPEG-1/H.263, VC-1/WMV + RealVideo
status, Theora, Dirac, ProRes, DNxHD/DNxHR, CineForm, FFV1, MJPEG,
JPEG 2000, HuffYUV/Ut Video/Lagarith status, Flash Screen Video /
Sorenson Spark status), each with ffprobe `codec_name` tokens,
profiles, bit depths, client-direct expectation and server transcode
route. `classifyVideoCodec({codecName, profile, pixFmt})` derives bit
depth, chroma subsampling and alpha from the pixel format and never
refuses an unknown codec (probe/transcode attempt, honest status).
`videoCodecPlan(...)` returns one action (`direct|transcode|status|
probe`) plus reasons/warnings covering Hi10P and 10/12-bit transcode,
HDR10/HDR10+/HLG/Dolby Vision handling, BT.601/709/2020 primaries,
4K/8K and high-frame-rate ladder caps, anamorphic SAR/DAR, interlaced
deinterlace handoff (§16), 3D side-by-side/top-bottom/frame-packed
display modes, alpha-channel preservation route, and rotation
metadata + manual override (§8 display state). `hdrPlan(...)` and
`displayGeometryPlan(...)` are the pure sub-decisions. Server
procedures `video.codecsCatalogue/codecClassify/codecPlan/codecHdr/
codecGeometry` auto-project to MCP; a Codecs sidebar section renders
the catalogue, a classify/plan readout and HDR/geometry readouts with
EN/CS/SK strings. Honest partials stay partial: Dolby Vision/HDR10+
dynamic-metadata preservation, frame-packed MVC, and alpha-preserving
transcode transport. No new dependencies; no profile special cases.
Status: **slice 37 implemented** (containers & formats §2, stacked on
slice 36; 354/474 parity): pure `packages/client/src/lib/video-containers.ts` is the single catalogue
of every §2 container family (ISO BMFF, Matroska, WebM, AVI,
MPEG-TS/PS, FLV/F4V + SWF status, ASF/WMV/WTV, Ogg, RealMedia,
3GP/GXF/MXF/DV, raw elementary, animated GIF/WebP/APNG, image
sequences, audio-only, playlist containers, HLS, DASH, Smooth
Streaming + torrent/magnet status, archives, ISO disc images).
`classifyContainer({name, probeFormat, mime})` resolves extension vs
ffprobe `format_name`: probe sniffing wins over extension, with the
two documented ambiguities disambiguated by extension
(`matroska,webm` -> WebM only for `.webm`; the `mov,mp4,...,3gp`
family -> broadcast only for `.3gp/.3g2`). `containerPlan(...)`
returns one action (`direct|remux|transcode|audio-only|playlist|
adaptive|extract|disc|status|probe`) plus repairs (moov-at-end
faststart remux, broken-AVI index rebuild, raw-stream fps) and
warnings; the existing server pipeline still makes the final
direct/remux/audio-transcode/transcode codec decision.
`imageSequencePlan(names, fps)` validates a numbered sequence
(pattern, gaps, duplicates, clamped fps, duration);
`animatedImagePlan` states loop behaviour. Server procedures

containerImageSequence/containerAnimated` auto-project to MCP; <!-- req:video-player-0089 -->
a Containers sidebar section renders the catalogue, a classify/plan
readout and the image-sequence planner with EN/CS/SK strings.
Status-only families (SWF, Smooth Streaming, torrent/magnet) state
their status and workaround in-app; archive stream-from-archive and
image-sequence session wiring stay partial until their transports
land. No new dependencies; no profile special cases.
Status: **slice 20 implemented** (UPnP/DLNA, cast & renderers §24
complete: SSDP discovery, DLNA renderer AVTransport/RenderingControl
with sink-aware direct/transcode profiles, tokenised DLNA media
server over the account library, toolbar renderer picker,
Chromecast Remote Playback + AirPlay picker with honest status;
pure `packages/client/src/lib/video-cast.ts`, `video.castCatalogue/upnpDiscover/
rendererProtocolInfo/rendererPlay/rendererControl/dlnaShare*`
auto-MCP; 228/474 parity; contract `.agents/requirements/video-cast-dlna.md`).
**slice 19 implemented** (stream output §21 complete +
§20 hardware-encoder status + §32 watch-together: progressive
tokenised HTTP MPEG-TS beside HLS, tee duplicate output
(primary + recording + push, `+global_header` fixing the empty
matroska recording slave), TTL for udp/rtp, SAP announcement
(RFC 2974/SDP, deletion on stop) with preview, watch rooms by
code carrying the sout HLS URL with host transport + drift
readout + chat, HW encoder family status in panel; pure
`packages/client/src/lib/video-sout.ts`, `video.soutCatalogue/sapPreview/
watchRoom*` auto-MCP; 222/474 parity; contract
`.agents/requirements/video-sout-watch.md`).
**slice 18 implemented** (recording/timeshift §19 +
convert remainder §20: rolling MPEG-TS timeshift ring with
behind-live clamp + buffered-range export, §17 recording
directory/pattern wired into record/schedule/export, convert
dialog with custom-profile editor (shared container/codec
validation), logo overlay + bitmap-subtitle burn-in via
filter_complex; pure `packages/client/src/lib/video-recording.ts`,

customProfileValidate` auto-MCP; 216/474 parity). <!-- req:video-player-0090 -->
**slice 17 implemented** (snapshot & frame capture §18:
PNG/JPEG snapshot with subtitles/adjustments/crop toggles, original
vs display resolution, sequential {seq} naming into a workspace
save folder (shared path guard, never overwrites; empty folder
downloads), copy frame to system clipboard + Dockflow clipboard
history, burst / every-N-seconds / scene-change extraction capped
at 120 frames, preview toast with Open/Reveal + sidebar preview
gallery; pure `packages/client/src/lib/video-snapshot.ts`,
`video.snapshotCatalogue/snapshot/frameExtraction` auto-MCP;
211/474 parity).
**slice 16 implemented** (preferences §17: 48-knob typed
catalogue over all eight VLC preference areas as canonical `video.*`
settings keys — Settings → Video section + panel Preferences section
with simple/advanced searchable tree, per-area/all reset with
confirmation, versioned JSON import/export, diff vs stock; keys are
theme-managed and every built-in profile ships a `video.json` layer;
mouse-wheel action/step + snapshot format/pattern wired end-to-end,

`video.preferencesCatalogue/Validate/Reset/Export/Import/Search` <!-- req:video-player-0091 -->
auto-MCP; 205/474 parity. Remaining consumption of some defaults
(EQ/language/cache/stream-chain) by playback pending).
**slice 15 implemented** (network remainder §15 + frame
handling §16: manual HLS quality override/cap, digest+basic auth
probe, advanced-open UI, proxy, cache/reconnect settings + plan,
SAP/SDP sessions, page-URL yt-dlp format extraction, UPnP/DLNA
browse, renderer status; cadence analysis — auto-deinterlace,
field-order/double-rate/decimation filter chain, drop/dup + A/V
sync policy, refresh judder, VFR + TS recovery engines;

sapParse/pageUrlProbe/upnpBrowse/frameAnalysis` auto-MCP; <!-- req:video-player-0092 -->
193/474 parity. DASH in-player restriction, automatic reconnect/
frame-policy player loops, renderer push pending).
**slice 14 implemented** (library views §12 remainder +
metadata §13: movies/shows/music-videos/other classification,
season grouping with missing episodes, collections, duplicate
detection, grid/list browse with genre/year/rating/watched/
resolution filters, embedded + folder poster art, cached server
thumbnails, media-information readout over a rich probe
(profile/level/pixFmt/bit depth/colour/HDR/layout/sample rate/
stream bitrate/attachments), tag write-back, cover/attachment
extract, SHA-256 verify, library JSON export/import + rebuild,
playback-statistics engine; `video.libraryViews/Browse`,
`posterArt`, `thumbnail`, `mediaInfo`, `editTags`,
`extractAttachment`, `checksum`, `playbackStatistics`,
`libraryExport/Import/Rebuild` auto-MCP; 181/474 parity. Fetched
poster provider, MKV editions, live statistics readout pending).
**slice 13 implemented** (playlist & queue §11 + chapters/
bookmarks §14: virtualised playlist table with column sort/filter,
drag-reorder, duplicates, dead-entry + duplicate clean, metadata
edit, M3U/XSPF export + M3U/PLS/XSPF/ASX/WPL/CUE import, seeded
shuffle materialised; play queue distinct from playlists with
play-next insertion, repeat/shuffle/skip-watched visible state,
context menu per item, totals/remaining; chapter menu + timeline
markers with name hover; bookmark rename + JSON export/import,
Postgres-synced; `video.playlist*`/`queuePlan`/`bookmark*` auto-MCP;
168/474 parity. Chapter hotkeys, MKV editions, manual skip markers
pending). **slice 12 implemented** (audio output & effects §10:
ordered server -af chain — loudnorm normalisation targets, 10-band
EQ + 11 presets + preamp, compressor/night presets, spatial
widen/mono/reverse/bs2b crossfeed/binaural, rubberband pitch,
karaoke centre cut, dialogue stage, ReplayGain track/album with
peak cap, resample rate/quality last; reorderable stages + bypass
all, global/per-file persistence, audio-transcode pipeline when the
chain is non-default; `video.audioCatalogue` + `video.replayGainScan`
(scan/write tags, album gain) auto-MCP; client output-device
setSinkId, spectrum/scope/VU/cover visualisation overlay
(same-origin only), queue crossfade fades + gapless preload;
155/474 parity. Overlapping dual-deck crossfade, sample-accurate
gapless, true HRTF, embedded cover-art extraction pending).
**slice 11 implemented** (display & adjustments §8 + window
§9: client-live aspect/crop incl. interactive rect/zoom+pan/fit/
rotate/flip with A/C/Z hotkeys, server effect chain — sharpen/blur/
grain/sepia/invert/posterize/chroma-key/motion-blur/gradient/edge/
emboss/water/mirror/kaleidoscope/psychedelic/puzzle, logo/marquee/
timecode/scope overlays, all VLC deinterlace modes as ffmpeg
equivalents, detelecine, fps/minterpolate, HDR tone-map curves,
colour-space conversion + gamut readout, global/per-file persistence
+ reset; fullscreen/PiP/mini/minimal, wake lock, pause-when-hidden <!-- req:video-player-0093 -->
vs background playback, tab title, cursor/controls auto-hide, touch <!-- req:video-player-0094 -->
double-tap/swipe/pinch; pure `packages/client/src/lib/video-display.ts`,
`video.displayCatalogue` auto-MCP, snapshot honours geometry+effects;
143/474 parity. Live server-effect sliders, threshold filter,
window-size coupling, Tauri always-on-top/chosen-display pending).
**slice 10 implemented** (subtitles §7, see changelog; 109/474).
**slice 9 implemented** (playback controls + seeking §5/§6:
transport bar extracted to `VideoTransport`, hold-to-scrub jump buttons,
configurable short/long jumps, chapter-aware prev/next, frame stepping
at probe fps, rate presets 0.1–31.25× + fine steps + pitch toggle,
click-to-toggle time display + ms, go-to-time (timestamp/%/chapter),
A–B loop with repeat count, buffered-range bar + buffering indicator,
OSD (title/volume/rate/seek, off option), VLC hotkeys + Media Session,
per-file rate/volume/mute/audio+subtitle delay remembered, server
audio-delay sync (`audioDelayMs` option: adelay/atrim, forces
audio-transcode), subtitle delay + fps resync on native cue tracks,
end-of-media behaviour setting, mid-stream retry with backoff at
position, audio-only display toggle; pure `packages/client/src/lib/video-playback.ts`
+ unit tests; 91/474 parity. ASS cue shifting, MCP control tool, <!-- req:video-player-0095 -->
shuffle, master volume, OSD styling, server frame fetch pending). <!-- req:video-player-0096 -->
**slice 8 implemented** (open/sources §1: workspace
file/folder picker multi-select media/all-files, folder + playlist
(M3U/PLS/XSPF/ASX/WPL/CUE) resolution into a queue with
next/previous/loop/auto-advance, enqueue vs replace, panel
drag-drop + paste classification incl. magnet status, recent media
pin/remove/clear/search, open-with start/end/rate/external
SRT-VTT subtitle/open-paused, inspectSource zero-byte/corrupt/
encrypted/no-streams health; 70/474 parity). **slice 7 implemented** (§32 and-more: transcript +
spoken-word search from text subtitle tracks with click-to-seek,
dual-subtitle cue data, scene-detection chapter index, skip
intro/credits from chapter titles + heuristic, EBU R128 loudness scan
with peak-capped gain targets, dialogue-enhancement filter builder,
clip GIF/WebP/MP4 export with caption, storage usage + cache-only

analytics, ambient colour bleed sampled from the frame, theatre mode; <!-- req:video-player-0097 -->
More sidebar section. AI speech-to-text/translation, watch-together,
phone remote, multi-view, DLNA/cast pending). Slice 6 implemented (disc + capture: DVD/Blu-ray/VCD/SVCD/
audio-CD classification, ISO9660/Joliet parsing server-side without
mounting, title/track extraction stream-copy to playable files, CUE
track split to FLAC + freedb lookup, CSS/AACS/BD+ status plain, drive
enumeration/eject; browser camera/screen/mic preview + level meter +
record upload, server V4L2/ALSA/x11grab/AVFoundation/gdigrab/dshow
capture to live HLS remuxed to file on stop, capture profiles. Menu
execution (DVD IFO/BD-J), physical-drive playback, capture→sout push
pending). Slice 5 implemented (network breadth: HLS/DASH/progressive
direct, RTSP/RTMP/SRT/RTP/FTP/WebDAV/radio relay to HLS, podcast +
Icecast). Slice 4 implemented (convert profiles incl. custom API profiles, batch queue of 2 encoder slots with progress/log-tail/cancel, trim/split-by-chapters/merge-with-re-encode-fallback/extract audio-subs-frames, text-subtitle burn-in + watermark, loudnorm + two-pass; realtime record copy/transcode with split + scheduled recording daily/weekly; stream-out tokenised HLS with tee-to-file and RTMP/SRT/UDP/RTP push; sidebar Convert·Record·Stream section + job list. Jobs/schedules are in-memory server state: survive panel close, not API restart — persistence pending. Bitmap-subtitle burn-in on convert, progressive-HTTP sout, custom-profile editor UI pending). Slice 3 implemented (library scan + filename parse, playlists manual/smart/M3U, watch state/continue watching, bookmarks, stats; unit tests video-library). Slice 2 implemented (ABR ladder 1080–240 + master playlist + quality menu, burn-in bitmap/text subtitles, deinterlace bwdif/yadif/w3fdif, eq/hue adjustments via server filter chain, audio-track switching, snapshot, storyboard seek preview, chapter markers/menu; smoke covers ladder/burn/ABR/snapshot/storyboard). Slice 1 (2026-12-27, the maintainer approved the
researched picks + explicitly approved proceeding past the install
execution-risk flag). Parity target: `.agents/requirements/video.md` (474 items).
Server-processing rule (ADR-0017): the server probes, remuxes,
transcodes, converts subtitles; the client is a playback surface +
input — **the server decides and prepares every byte the client
decodes** (§5).

### Dependency comparison (researched, not first-option) <!-- req:video-player-0098 -->

- **Player engine: Shaka Player 5.4 over hls.js.** hls.js is smaller <!-- req:video-player-0099 -->
  (~156 kB gzip vs Shaka ~239 kB) and more downloaded, but HLS-only.
  Shaka plays HLS + DASH through one API, with multi-DRM
  (Widevine/PlayReady/FairPlay), offline IndexedDB storage, LL-HLS,
  CEA-608/708 and experimental MKV — the VLC-parity breadth this plan
  needs (DASH/network input is in the parity checklist). The panel
  chunk is lazy, so size is contained; hls.js would force a second
  engine later, violating final-architecture/unify rules. Vidstack is
  security-only maintenance until Jan 2028; Video.js v10's SPF engine
  is explicitly "simple ABR only" and its UI layer is redundant with
  Dockflow chrome.
- **Subtitles: JASSUB 2.5 (libass WASM/WebGL) over ass.js / <!-- req:video-player-0100 -->
  SubtitlesOctopus.** ass.js is ~60x smaller with browser CJK font
  fallback, but renders on the main thread — measured 8.4 fps with an
  18.8 s freeze on heavy ASS typesetting vs JASSUB 59.9 fps / 0.07 s.
  JASSUB is the same libass renderer mpv uses (full fidelity, karaoke,
  embedded fonts), ~2.2 MB in the lazy panel chunk, single-thread
  fallback without COOP/COEP. WebVTT conversion is the fallback for
  text tracks; bitmap subtitles burn in server-side (later slice).
- **Transcode: system ffmpeg 9.1 subprocess now, jellyfin-ffmpeg as <!-- req:video-player-0101 -->
  drop-in later.** jellyfin-ffmpeg adds tonemapx (fused SIMD HDR->SDR,
  ~3-5x the zscale chain), tonemap_cuda and HW patches — but this VM
  has no GPU (`/dev/dri` absent), so those paths buy nothing today and
  a pinned ~80 MB binary adds update burden. Binary path is
  env-configurable (`DOCKFLOW_FFMPEG`/`DOCKFLOW_FFPROBE`) so
  jellyfin-ffmpeg drops in when a GPU host exists. GStreamer suits
  long-lived live pipelines, not file transcode/remux jobs; ffmpeg's
  codec/container breadth wins here. CPU encode is the assumption:
  realtime 4K HEVC transcode is not assumed; ladder + segment cache
  (§5.4) exists because of this.

### Slice 1 shipped <!-- req:video-player-0102 -->

Panel `video` (Shaka playback, transport overlay, global-toolbar <!-- req:video-player-0103 -->
actions, subtitle menu with JASSUB ASS + native WebVTT, rate, PiP,
fullscreen, position heartbeat), server `video.*` tRPC
(capabilities/probe/open/session/state/close, auto-projected as MCP
tools, host-gated file sources), HTTP surface `/api/video/stream`
(Range direct), `/api/video/hls` (ffmpeg fMP4 segment cache under
`data/video-cache/`), `/api/video/sub` (WebVTT conversion + ASS
extraction). Verified by `.dev/scripts/video-smoke.ts` (generated MKV
H.264/AAC/ASS: probe, decision matrix, HLS segmenting, ASS->WebVTT).
API restart + hard-reload to go live.

- Panel id: `video` (added to `PANEL_IDS`/`PANEL_REGISTRY` in <!-- req:video-player-0104 -->
  `packages/client/src/lib/layout.ts`, lazy chunk, titleKey `video`, i18n EN/CS/SK,
  heavy-panel prefetch policy). Display name **Video** (generic naming
  like Image/Vector/PCB; parity target VLC stays in docs).
- One panel instance per open source, per-file tab pattern: <!-- req:video-player-0105 -->
  `video:<sourceId>` where `sourceId` is the server media-session id,
  so Dockview tabs, pinned apps, saved layouts and session restore
  work unchanged. A bare `video` panel is the library/queue home

- File-type routing: `.mp4 .m4v .mov .mkv .webm .avi .ts .m2ts .mts <!-- req:video-player-0106 -->
  .mpg .mpeg .vob .flv .wmv .asf .ogv .3gp .mxf .dv .gif .webp
  .m3u .m3u8 .pls .xspf .iso` + audio-only extensions (shared with the
  future Music panel — routing table decides default, "Open with"
  lists both) route to Video from Explorer, omnibar, drag-drop and
  clipboard paste. Extension→panel map lives in the one registry table
  shared with Document/Image routing; ffprobe sniffing wins over
  extension. "Open with" context action lists Video for every routable
  type.
- Opening a folder/playlist creates a queue session; opening a file <!-- req:video-player-0107 -->
  inside a library folder offers "play folder as queue" (setting).

- **Global toolbar** (ADR-0026): panel `actions` = Open, Open URL, <!-- req:video-player-0108 -->
  Play/Pause, Stop, Previous/Next, Loop, Shuffle, Fullscreen, PiP,
  Snapshot, Record. Focused-target actions via `useToolbarFocus`:
  playing item → tracks (audio/subtitle/quality), rate, A–B loop,
  go-to-time, effects; playlist item → play next, enqueue, info,
  reveal, remove; library item → play, enqueue, mark watched, rate.
  Transport controls are also an in-panel bottom overlay (content,
  auto-hiding in fullscreen) — the toolbar mirrors, never duplicates

- **Context menu**: target types `video-surface`, `video-item` <!-- req:video-player-0109 -->
  (playlist/library), `video-chapter`, `video-bookmark` via
  `useContextActions` + `ctxAttrs`; customisable through
  `general.contextMenu` like every other target.
- **Omnibar**: every menu item (parity §33) as <!-- req:video-player-0110 -->
  `useOmnibarContribution` entries; fuzzy search over library titles,
  playlists, chapters, recent; `play <title>`, `seek 12:34` parsing.
- **Keybindings**: parity §27 defaults registered under namespace <!-- req:video-player-0111 -->
  `video.*`, rebindable, conflict-checked against shell bindings;
  single-key bindings active only while the video panel has focus and
  no text field is editing. OS media keys via Media Session API.
- **Status contributions**: codec/resolution/fps, pipeline kind <!-- req:video-player-0112 -->
  (direct/remux/transcode + rung), bitrate, buffer health, dropped
  frames, rate, recording state.

- Settings section `video` (schema-driven): interface, audio, video, <!-- req:video-player-0113 -->
  subtitles/OSD, input/codecs (caching, pipeline policy), stream
  output, playlist, privacy, advanced — mirroring parity §17, stored
  in the settings JSON layer so profiles can ship `video.json`.

  presets, convert profiles persist per account: localStorage cache +
  Postgres ("data everywhere"), revisioned save queue (ADR-0027).

  pipeline: PipelineDecision;     // §5

  updatedAt: string;              // revisioned, ADR-0027

- **Library**: Postgres tables `video_library_folders`, <!-- req:video-player-0114 -->
  `video_library_items` (path, probe cache FK, parsed title/year/
  season/episode, watched, rating, playCount, lastPosition, poster
  ref), `video_playlists` + items, `video_bookmarks`,
  `video_watch_state` (per source hash), `video_jobs` (probe/
  thumbnail/transcode/convert/record), `video_convert_profiles`.
  Internal tables hidden from Database panel by default (house rule).
- **Caches** (server file store under project data dir): <!-- req:video-player-0115 -->
  `data/video-cache/{probe,thumbs,storyboard,segments,subs,posters}/`,
  content-keyed, LRU with per-account quota + global ceiling, prune
  policy in settings (parity §32 storage manager).

### 3. API contract (tRPC `video.*`, auto-projected as MCP tools) <!-- req:video-player-0116 -->

- Sessions: `video.open` (source + client capabilities → session + <!-- req:video-player-0117 -->
  pipeline + stream URLs), `video.session`, `video.close`,
  `video.control` (play/pause/seek/rate/volume/track/delay/loop/
  shuffle/next/previous — one mutation, discriminated union, so MCP
  gets one obvious tool), `video.state` (poll/heartbeat position
  sync, revisioned).
- Library: `video.libraryFolders` CRUD, `video.libraryScan` (job), <!-- req:video-player-0118 -->
  `video.libraryItems` (paginated/filtered), `video.libraryUpdate`
  (watched/rating), `video.recent`, `video.continueWatching`.
- Playlists/queue: `video.playlists` CRUD + items reorder, <!-- req:video-player-0119 -->
  `video.queue` get/set/enqueue/playNext.
- Tracks/subs: `video.subtitleSearch`, `video.subtitleDownload`, <!-- req:video-player-0120 -->
  `video.subtitleUpload`, `video.extractTrack`, `video.snapshot`.
- Jobs: `video.convert` (profile + trim + tracks → job), <!-- req:video-player-0121 -->
  `video.record` start/stop, `video.jobs` list/cancel/logs,
  `video.streamOut` start/stop (sout, host-access + tokenised URL).
- Info: `video.probe` (arbitrary source, host-access for files), <!-- req:video-player-0122 -->
  `video.capabilities` (server ffmpeg encoders/hwaccel report).
- Host-access gating (`hostProcedure`): local file sources, library <!-- req:video-player-0123 -->
  folders, recording/convert output paths, stream-out, DLNA serve,
  metadata write-back. URL sources: SSRF guard (§7). Destructive MCP
  calls (delete library item/playlist, overwrite on convert) go

#### Streaming endpoints (plain HTTP, not tRPC — range/segment semantics) <!-- req:video-player-0124 -->

- `GET /api/video/stream/:sessionId` — direct-play file with Range, <!-- req:video-player-0125 -->
  conditional requests, correct MIME; signed expiring token bound to
  account+session.
- `GET /api/video/hls/:sessionId/index.m3u8` + `/:rendition/:segment` <!-- req:video-player-0126 -->
  — remux/transcode HLS (fMP4/CMAF segments), live-edge + DVR window
  for live sources.
- `GET /api/video/sub/:sessionId/:stream.vtt` — converted subtitle <!-- req:video-player-0127 -->
  track (WebVTT); ASS original served for client ASS renderer (D4).
- `GET /api/video/thumb/:itemId`, `/storyboard/:sessionId/:n` — <!-- req:video-player-0128 -->
  poster/storyboard JPEGs from cache.
- All endpoints: auth cookie or signed token, per-account scoping, <!-- req:video-player-0129 -->
  rate/size caps, no directory listing, path traversal impossible by
  construction (ids, never client-supplied paths).

- `<video>` element + MSE where needed (D1): direct play sets `src`; <!-- req:video-player-0130 -->
  remux/transcode attaches HLS via MSE; native HLS on Safari.

- Subtitles: native `<track>` WebVTT for text tracks; ASS via D4 <!-- req:video-player-0131 -->
  renderer overlay; burn-in arrives already in the video. Dual
  subtitles = two tracks/overlays with independent styling.

  before/after, ambient/theatre mode chrome — vector/React only.
- Client reports capabilities once per open: `canPlayType` matrix, <!-- req:video-player-0132 -->
  `MediaSource.isTypeSupported` for candidate codecs, display size/
  DPR, HDR display hint (`matchMedia('(dynamic-range: high)')`),
  max decode resolution probe. Server decides pipeline from this.
- Position heartbeat every 5 s + on pause/seek/close; server state <!-- req:video-player-0133 -->
  wins on conflict (revisioned); another tab/device resumes exactly.

### 5. Server pipeline — direct / remux / transcode (the core decision) <!-- req:video-player-0134 -->

#### 5.1 Decision matrix (server, per session, from probe + capabilities) <!-- req:video-player-0135 -->

   client-decodable, subtitle mode satisfiable: serve file with <!-- req:video-player-0136 -->
   Range. Zero CPU. (mp4/h264/aac, webm/vp9/opus, mkv only if client
   claims it — Chrome does not reliably, so MKV usually remuxes.)

   fragmented MP4/HLS segments on demand. Near-zero CPU, seek = <!-- req:video-player-0137 -->
   restart segmenter at keyframe ≤ target (accurate-seek offset
   carried in playlist). Audio/subtitle track selection is free here.
3. **Audio transcode** — video decodable, audio not (DTS/TrueHD/FLAC <!-- req:video-player-0138 -->
   in MKV): copy video, encode AAC/Opus. Cheap.

   encode ladder (below). Expensive; job-managed, cached.
5. **Burn-in** — bitmap subtitles (PGS/VobSub/DVB) or ASS with <!-- req:video-player-0139 -->
   client renderer unavailable: transcode with subtitle filter;
   stated in UI ("subtitles burned in — quality ladder applies").

#### 5.2 Transcode ladder + encoder policy <!-- req:video-player-0140 -->

- Rungs (capped by source): 1080p/8 Mb/s, 720p/4, 480p/1.5, 360p/0.8 <!-- req:video-player-0141 -->
  H.264 + AAC (universal MSE decode); AV1/VP9 ladder as opt-in
  quality mode when client supports it (encode cost stated).
- Encoder: libx264 `veryfast` default, `faster` under load, CRF 20–23 <!-- req:video-player-0142 -->
  + maxrate caps per rung; two-pass only for convert jobs, never live. <!-- req:video-player-0143 -->
- Segmenting: 4 s fMP4 segments, keyframe-aligned across rungs, <!-- req:video-player-0144 -->
  encode-ahead window (default 60 s) then pause encoder (throttle),
  resume on buffer drain; seek kills + restarts at target segment.
- Cache: encoded segments keyed by (source hash, rung, segment, <!-- req:video-player-0145 -->
  filter-chain hash) — rewatch/resume/second viewer reuses; LRU quota.
- Concurrency: global encoder slots (default 2 on this VM), fair <!-- req:video-player-0146 -->
  queue, per-account cap; queue position shown honestly in panel.
- HDR sources: tone-map to SDR (libplacebo/zscale+hable class filter, <!-- req:video-player-0147 -->
  D3) for SDR clients; HDR passthrough only when client + display
  claim PQ/HEVC/AV1 decode — stated per session in info dialog.
- Deinterlace/effects/adjustments are filter-graph insertions; live <!-- req:video-player-0148 -->
  adjustment changes restart pipeline at position (segment cache key
  includes filter hash, so toggling back is instant).

#### 5.3 Latency tiers (ADR-0017 interpretation for video) <!-- req:video-player-0149 -->

- **Tier 0 — server authoritative**: probe, pipeline decision, track <!-- req:video-player-0150 -->
  lists, library, jobs, watch state. Ack < 100 ms tailnet.
- **Tier 1 — client decode of server-prepared stream**: the browser <!-- req:video-player-0151 -->
  decodes H.264/AV1/etc. in hardware; this is rendering, not
  processing of record — identical in kind to drawing server tiles in
  Image. Every creative/transformative operation (transcode, filter,
  burn-in, tone-map) is server-side.
- **Tier 2 — client-only presentation**: volume, rate (with pitch <!-- req:video-player-0152 -->
  correction via WebAudio where available, server rubberband on
  convert), subtitle styling/position, aspect/crop display transform,
  PiP/fullscreen. None alters media of record; snapshot/convert
  re-apply settings server-side.
- **Offline**: direct-play files can cache via service worker <!-- req:video-player-0153 -->
  (opt-in smart download, parity §32); transcode sessions require
  server — stated, not hidden.

#### 5.4 Honest performance envelope (this VM) <!-- req:video-player-0154 -->

- Direct/remux/audio-transcode: unlimited practical concurrency, <!-- req:video-player-0155 -->
  start < 1 s. Transcode 1080p H.264 veryfast: ~realtime per slot on
  1.5 shared CPUs is **not guaranteed** under parallel agent load;
  ladder starts at a lower rung and steps up (adaptive), pre-transcode
  job ("prepare for smooth playback") offered for library items, and
  segment cache makes second play free. 4K HEVC → 1080p transcode is
  slower than realtime here: UI says so and offers pre-transcode.
  Numbers to be measured in slice 0 spike and recorded here.

- Text tracks (SRT/mov_text/ASS/VTT): extract + convert server-side. <!-- req:video-player-0156 -->
  SRT/VTT → WebVTT native track. ASS/SSA → served raw to client ASS
  renderer (D4) for full styling, WebVTT conversion as fallback
  (styling loss stated).
- Bitmap tracks (PGS/VobSub/DVB): burn-in path (§5.1.5); optional OCR <!-- req:video-player-0157 -->
  to text (tesseract-class, D6) as background job, result cached as
  an extra text track.
- External files: upload/auto-match by filename; charset detection <!-- req:video-player-0158 -->
  server-side; delay/fps resync applied server-side to served VTT
  (client delay is Tier-2 offset on top).
- Download providers: OpenSubtitles-class API (key-gated, opt-in, <!-- req:video-player-0159 -->
  hash + title search); AI generation/translation (§32) via existing
  gateway/local models — same sourcing decision as Image D4.

  reuse browser-proxy guard — private/link-local/metadata ranges
  blocked, redirect re-validation, credential stripping cross-origin,
  streaming size caps. LAN stream sources (RTSP cameras, DLNA) are a
  host-access-only explicit allowlist setting, never default.

  shell), protocol whitelist (`file,http,https,tcp,udp,rtp,rtsp,srt`
  per source kind; `concat`/filter-script injection impossible —
  filter graphs built from typed parameters only).
- Signed stream URLs expire (default 6 h), bound to account+session; <!-- req:video-player-0160 -->
  sout/DLNA tokens revocable; credentials in URLs redacted in logs/UI.
- Host-access flag gates everything touching host files/devices (§3); <!-- req:video-player-0161 -->

Nothing below is installed or chosen. Sizes/licences as known 2026-12; <!-- req:video-player-0162 -->
verify at pick time. Already present: system ffmpeg/ffprobe 9.1 (GPL
build) — using it as a subprocess is the baseline every option builds
on; no npm ffmpeg wrapper is required (typed argv builder is ours).

#### D1. Client playback engine (MSE/HLS/DASH) <!-- req:video-player-0163 -->

<!-- req:video-player-0164 -->

| **Native `<video>` + hls.js** (recommended) | hls.js ~500 kB in panel chunk only; battle-tested ABR, MSE fMP4/TS, live/DVR; DASH added later via dash.js if needed. Safari native HLS path kept. MIT/Apache. |
| Shaka Player | HLS+DASH+DRM(EME) in one, Google-maintained; larger, opinionated UI-less core; best if DRM/DASH matter early. Apache-2.0. |
| dash.js + hls.js | Two engines, two ABR behaviours to unify; only if DASH is slice-1. |
| Video.js / Plyr / Vidstack | UI frameworks — Dockflow chrome is custom anyway; Vidstack headless core is respectable but adds abstraction over hls.js. |
| mpv/VLC WASM | No credible full build; decode in WASM = slow, no HW accel. Rejected. |
| Tauri native (libmpv/libvlc sidecar) | True VLC-class decode incl. discs/passthrough on desktop; native binary per OS, IPC surface, web client still needs the server pipeline — two engines to keep in parity. Phase-2 option, §10. |
Recommendation: hls.js + native; Shaka only if the maintainer wants DASH/EME <!-- req:video-player-0165 -->
in slice 1–2.

#### D2. Server media engine distribution <!-- req:video-player-0166 -->

<!-- req:video-player-0167 -->

| **System ffmpeg 9.1 subprocess** (recommended) | Already installed, full codec set incl. x264/x265/SVT-AV1/libass/libbluray; GPL build — subprocess invocation, licence review for commercial distribution (§10); VM-replacement reinstall must enter `.dev/ops/ensure-stack.sh`. |
| Static build (BtbN/jellyfin-ffmpeg) in `~/workspace/tools/` | Pinned version, jellyfin build adds tone-mapping/HW patches; ~80 MB binary to manage/update; same GPL terms. |
| ffmpeg.wasm (client or server) | 25 MB+, single-thread-class speed, no HW; violates server-processing spirit on client. Rejected. |
| GStreamer pipeline | Flexible graph model; second ecosystem, weaker codec breadth than ffmpeg here. |
Recommendation: system ffmpeg now; pin jellyfin-ffmpeg static only if <!-- req:video-player-0168 -->
tone-mapping quality demands it (spike in slice 0).

#### D3. HDR tone mapping <!-- req:video-player-0169 -->

<!-- req:video-player-0170 -->

| **ffmpeg zscale + tonemap (hable/reinhard/mobius)** (recommended start) | In current build via libzimg; good quality, CPU cost at 4K stated. |
| libplacebo (Vulkan) | Best quality + Dolby Vision handling; disabled in this build, needs GPU/Vulkan on VM (none). Tauri/host future. |
| Skip (clip PQ to SDR) | Washed/dark HDR — not production grade. Rejected. |

#### D4. ASS/SSA subtitle renderer (client) <!-- req:video-player-0171 -->

<!-- req:video-player-0172 -->

| **JASSUB (libass WASM)** (recommended) | True libass rendering incl. karaoke/animations/fonts; ~2 MB WASM in panel chunk, worker-based; MIT + libass ISC. |
| assjs / SubtitlesOctopus | Older/less complete; Octopus is JASSUB's predecessor. |
| Server burn-in only | Zero client cost, but forces transcode for every ASS track (anime fansubs) — kills direct play. Fallback only. |
| WebVTT conversion only | Loses all ASS styling/positioning. Fallback only. |

#### D5. Metadata / poster / subtitle providers <!-- req:video-player-0173 -->

<!-- req:video-player-0174 -->

| **Embedded tags + folder art first; TMDB-class provider opt-in** (recommended) | Works offline/private by default; provider needs API key in `.env`, sends titles out — explicit opt-in toggle (parity §28). |
| OpenSubtitles API | De-facto subtitle source; account/key, rate limits; opt-in. |
| yt-dlp (page-URL extraction) | Unlocks YouTube-class sources; Python binary, cat-and-mouse breakage, ToS grey area — maintainer decision, off by default. |
| MusicBrainz/CDDB for audio CD | Free, keyless-ish; niche. |

#### D6. AI/OCR extras (§32) <!-- req:video-player-0175 -->

Whisper-class STT (local faster-whisper vs gateway), subtitle <!-- req:video-player-0176 -->
translation via LiteLLM gateway, PGS OCR via tesseract, scene/skip
detection via ffmpeg filters (scdet/silencedetect) first — decide with
the shared AI sourcing decision (Image D4), not separately.

#### D7. Cast / DLNA <!-- req:video-player-0177 -->

<!-- req:video-player-0178 -->

| **DLNA/UPnP via custom SSDP+SOAP in Bun** (recommended start) | No heavy dep; discovery needs LAN multicast from server — host-access + allowlist; renderer profiles hand-maintained. |
| Chromecast (castv2 / Google Cast SDK) | Web sender SDK needs HTTPS origin + registered app id; tailnet-only origin complicates. Status-documented until public origin exists. |
| AirPlay | Proprietary, no open sender. Status only. |

0. **Decisions + spikes**: the maintainer picks D1–D7 load-bearing (D1, D2, <!-- req:video-player-0179 -->
   D4); spike direct/remux/transcode start + seek latency, x264
   realtime factor at 720p/1080p on this VM, MKV→fMP4 remux seek
   accuracy, JASSUB render check; extend `.dev/scripts/verify.ts` parity
   counter to all `.agents/requirements/*.md` (today only sheet/slide/document
   — shared slice-0 debt). Exit: measured numbers recorded in §5.4.
1. **Player core**: panel + routing, open file/URL, probe, direct + <!-- req:video-player-0180 -->
   remux pipeline, transport/seek/rate/volume, audio/subtitle track
   switching (VTT), fullscreen/PiP, queue basics, watch-state resume,
   MCP via `video.*`. (Parity §§1–7 core.)
2. **Transcode + ladder**: HLS ABR, audio-transcode, burn-in bitmap <!-- req:video-player-0181 -->
   subs, ASS renderer, deinterlace, adjustments/effects chain,
   snapshot, storyboard thumbnails. (§§5,7,8,16,18.)
3. **Library + playlists**: watched folders, scan jobs, posters, <!-- req:video-player-0182 -->
   continue watching, smart playlists, bookmarks/chapters UI,
   metadata/info dialogs, preferences complete. (§§11–14,17.)
4. **Convert/record/sout**: profiles, batch jobs, trim/merge/extract, <!-- req:video-player-0183 -->
   recording + scheduler, stream-out HLS/RTMP/SRT. (§§19–21,35.)
5. **Network breadth**: HLS/DASH input ABR, RTSP/SRT/RTP, podcast/ <!-- req:video-player-0184 -->
   radio, DLNA browse+serve+render, subtitle download. (§§15,24,36.)
6. **Disc + capture**: ISO/DVD/Blu-ray/CD, camera/screen capture. <!-- req:video-player-0185 -->
   (§§22–23; legal status §10.)
7. **And more**: AI subs/translation, transcript/search, watch <!-- req:video-player-0186 -->
   together, remote, multi-view, ambient/theatre. (§32.)

- **DRM**: Widevine/FairPlay/PlayReady content (Netflix-class) cannot <!-- req:video-player-0187 -->
  be played by a server-transcode pipeline — EME requires the CDM in
  the client and forbids the server touching decoded frames. Dockflow
  plays DRM-free media; EME passthrough for licensed sources is a
  Shaka/D1-dependent future, documented in-app (parity §30).

  open decoder path to correct colour, Atmos object audio decodes to
  channel bed at best. HDR10/HLG + TrueHD/DTS-HD core are the honest
  ceiling; per-file status shown in info dialog.

  status-documented, not silently broken. No key circumvention ships.
- **Codec patents/licences**: H.264/HEVC/AAC encode carries patent-pool <!-- req:video-player-0188 -->
  terms; system ffmpeg is a GPL build (x264/x265). Subprocess use on
  a self-hosted VM is fine; commercial distribution needs licence
  review (encoder choice, GPL obligations) before shipping binaries.
- **CPU ceiling**: §5.4. No GPU on VM; 4K transcode and multi-stream <!-- req:video-player-0189 -->
  transcode are queue/pre-transcode territory until a host/Tauri
  native path (D1) or GPU exists.

  browser/OS; capability probe + transcode fallback hides it, at CPU
  cost. Safari native HLS vs MSE behaviour differences need fixture
  testing on a configured Mac.

  tailnet-only deployment may block it entirely (D7).

- **Fixture corpus** (`.dev/tests/fixtures/video/`): generated + collected <!-- req:video-player-0190 -->
  samples per container/codec/track/subtitle/HDR/interlace class
  (ffmpeg lavfi-generated where possible — no copyrighted media in
  repo); probe snapshot assertions per fixture.
- **Pipeline matrix smoke** (`.dev/scripts/video-smoke.ts`, house pattern): <!-- req:video-player-0191 -->
  for each fixture × fake capability profile → expected pipeline kind;
  remux/transcode segment production; seek restart; subtitle
  conversion diff; snapshot; convert profile round-trip.
- **Live verification**: headless Chrome playback (muted autoplay) <!-- req:video-player-0192 -->
  screenshots + `video.currentTime` progression assertions; parity
  boxes flip only with verification note.
- **Performance budgets**: panel chunk lazy (zero initial-bundle <!-- req:video-player-0193 -->
  cost), direct start < 500 ms, remux < 1 s, transcode first segment
  < 3 s, seek-to-frame < 300 ms direct/remux — measured headlessly,
  recorded per slice.

1. D1 playback engine (hls.js recommended vs Shaka for DASH/EME). <!-- req:video-player-0194 -->
2. D2 ffmpeg distribution (system recommended) + GPL/commercial <!-- req:video-player-0195 -->
   licence posture.
3. D4 ASS renderer (JASSUB recommended) — panel chunk +2 MB WASM. <!-- req:video-player-0196 -->
4. D5 providers: TMDB-class posters, OpenSubtitles, yt-dlp — each <!-- req:video-player-0197 -->
   opt-in/key/ToS call.
5. D7 cast scope given tailnet-only origin. <!-- req:video-player-0198 -->
6. Slice order confirmation (§9) — library (3) vs convert/record (4) <!-- req:video-player-0199 -->
   vs network breadth (5) priority.
7. Music panel boundary: audio-only files default to Video or Music <!-- req:video-player-0200 -->
   once both exist (shared routing table, §1).
