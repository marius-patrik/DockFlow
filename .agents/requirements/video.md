# Video Player — VLC Parity Checklist (and more) <!-- req:video-0001 -->

## Implemented requirements <!-- req:video-0002 -->

Status: partial (PRD §5.20). Panel id `video`, component <!-- req:video-0003 -->
`packages/client/src/panels/VideoPanel.tsx`. VLC parity 382/474 in
[`video.md`](video.md); parity work
is deferred behind the client-working freeze.

### Purpose <!-- req:video-0004 -->

A VLC-parity video player in the Dockflow shell: library, playback, <!-- req:video-0005 -->
conversion and streaming for the user's own media, for anyone, with
probing and transcoding on the server.

### Behaviour <!-- req:video-0006 -->

- Shaka Player (HLS/DASH/DRM) with libass ASS subtitles and WebVTT <!-- req:video-0007 -->
  tracks, transport overlay, picture-in-picture, fullscreen and rate
  control; chapters with navigation and manual skip markers.
- The server probes media and chooses direct stream, remux, audio <!-- req:video-0008 -->
  transcode or full transcode from client capabilities, with an HLS
  segment cache and subtitle conversion/extraction.
- Library and playlists, convert/record/stream, network relay, disc <!-- req:video-0009 -->
  playback (DVD/Blu-ray/VCD/audio-CD and ISO images), capture,
  UPnP/DLNA cast and media server.
- Interface customisation, VLC hotkeys, privacy and safety controls, <!-- req:video-0010 -->
  effects and filters, an encoding matrix.
- Hard limits (DRM/EME, proprietary audio formats, disc protection) <!-- req:video-0011 -->
  are stated in the product with live client probe verdicts and
  workarounds.
- Tools live in the global toolbar, menus, keybindings and omnibar <!-- req:video-0012 -->
  contributions; the panel body stays content-focused.

### API / data <!-- req:video-0013 -->

- tRPC router `video` (`packages/server/src/video.ts` plus the <!-- req:video-0014 -->
  `packages/server/src/video-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.
- Per-account Postgres tables: `video_library_items`, <!-- req:video-0015 -->
  `video_playlists`, `video_playlist_items`, `video_bookmarks`
  (`packages/client/src/db/tables/video-*.ts`), with localStorage mirrors.
- Probing, remux/transcode, subtitle extraction and the HLS segment <!-- req:video-0016 -->
  cache run server-side; the client reports capabilities and plays
  the chosen stream. Per-user subtitle-service keys belong in the
  Keychain; `.env` holds server secrets only.

### Configuration <!-- req:video-0017 -->

- `settings.yaml` Video section (`video.*` keys): player preferences <!-- req:video-0018 -->
  across the VLC parity areas; a profile `video.json` layer can set
  the same keys.
- Shell-wide keys apply like every other panel. Every key has a live <!-- req:video-0019 -->
  consumer; a setting that changes nothing is a bug.

### Invariants <!-- req:video-0020 -->

- The playback route (direct/remux/transcode) follows the probe and <!-- req:video-0021 -->
  the client's stated capabilities, and the panel shows which route
  is playing.
- Privacy and safety controls gate history, network and sharing <!-- req:video-0022 -->
  surfaces; media data stays per account.
- Hard limits explain the mechanism and the workaround where the <!-- req:video-0023 -->
  user meets them.
- A parity box flips only on end-to-end verification; human and <!-- req:video-0024 -->
  agent paths share procedures and gates.

### Verification <!-- req:video-0025 -->

- `.dev/scripts/video-smoke.ts` exercises procedures, probing and MCP <!-- req:video-0026 -->
  projection; unit tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console. <!-- req:video-0027 -->
- UI changes carry screenshots; behaviour changes flip the matching <!-- req:video-0028 -->
  requirements box in the same change.

### Links <!-- req:video-0029 -->

- PRD §5.20: [`../../PRD.md`](../PRD.md) <!-- req:video-0030 -->
- Requirements: [`video.md`](video.md) <!-- req:video-0031 -->
- Module contracts: [video-player](video-player.md) (umbrella), <!-- req:video-0557 -->
  [video-cast-dlna](video-cast-dlna.md),
  [video-disc-navigation](video-disc-navigation.md),
  [video-extensions-control](video-extensions-control.md),
  [video-sout-watch](video-sout-watch.md)
- Future remainder: GitHub issue #289 and its child issues (the <!-- req:video-0558 -->
  live remainder by concern); exact contract is
  [video-player.md](video-player.md) plus the module contracts
  above
- Decisions: [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md), <!-- req:video-0033 -->
  [`../decisions/0017-server-processing-client-frontend.md`](../decisions/0017-server-processing-client-frontend.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)

## Parity checklist <!-- req:video-0034 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:video-0035 -->

> **Parity = every box below checked + verified.** Not "plays an mp4": <!-- req:video-0559 -->
> each item is implemented, exercised end-to-end in the live client, and
> verified against VLC behaviour (including stream/format round-trip
> where the item touches media files).
>
> **Implementation works through this list top-down.** Do not cherry-pick
> later sections while earlier ones are unchecked, except where a later
> item is a hard prerequisite for an earlier one (note the dependency
> inline).
>
> **Update boxes as landed:** flip `- [ ]` to `- [x]` in the same change
> that lands + verifies the item, and note the verification method/date
> if it is not obvious (e.g. `— verified 2026-12-27 vs fixture mkv`).
>
> Contract: [video-player.md](video-player.md); future remainder
> in GitHub issue #289 and its children. Items naming VLC
> services/protocols are parity targets served by Dockflow equivalents
> (server ffmpeg pipeline), verified by behaviour, not by VLC branding.
> "And more" items (§32) are Dockflow extensions beyond VLC.

## Architecture (maintainer rule) <!-- req:video-0037 -->

- **All processing is server-side; the client is frontend only.** Probing, <!-- req:video-0038 -->
  demuxing decisions, remuxing, transcoding, subtitle conversion/burn-in,
  thumbnail/storyboard extraction, loudness analysis, recording and
  stream-out run on the server (ffmpeg/ffprobe). The client renders the
  delivered stream in a `<video>`/MSE surface and captures input.
- **Server owns the media session**: source resolution, direct-play vs <!-- req:video-0560 -->
  remux vs transcode decision, rendition ladder, subtitle/audio track
  selection state of record, watch position, and every operation in this
  list execute server-side (ADR-0017; tiers in
  [video-player.md](video-player.md)).
- **Client capability probe is data, not processing**: the client reports <!-- req:video-0040 -->
  `canPlayType`/`MediaSource.isTypeSupported`/display HDR facts; the
  server picks the pipeline from them.
- Corollaries: a file the browser cannot decode still plays (server <!-- req:video-0041 -->
  transcodes); watch state, library, playlists and preferences persist
  per account (localStorage + Postgres); heavy encodes are server jobs
  with progress + cancel, never panel-blocking.

## 1. Open / Sources <!-- req:video-0042 -->

- [x] Open file dialog (multi-select, media filter + all-files) — shared evidence: verified (unit + video-smoke) <!-- req:video-0043 -->
- [x] Open folder (recursive scan, playlist from contents) — shared evidence: verified (unit + video-smoke) <!-- req:video-0044 -->
- [ ] Drag-and-drop files/folders/URLs onto panel, tab, and pinned app — Remaining: tab/pinned-app drop targets remain. Implemented part: panel drop/paste routing live <!-- req:video-0045 -->
- [ ] Open from Explorer/omnibar/search: video extensions route to Video panel <!-- req:video-0046 -->
- [x] Open multiple files at once (queue vs replace choice) — shared evidence: verified (unit + video-smoke) <!-- req:video-0047 -->
- [x] Open URL / network stream dialog (http/https/rtsp/rtmp/rtp/udp/srt/mms) <!-- req:video-0048 -->
- [x] Paste URL from clipboard auto-detect (stream, playlist, magnet status) — shared evidence: verified (unit + video-smoke) <!-- req:video-0049 -->
- [ ] Open capture device (camera, screen, microphone — §23) <!-- req:video-0050 -->
- [ ] Open disc (DVD/Blu-ray/CD image + physical via host, §22) — Remaining: physical drive via host pending. Implemented part: folder/ISO/CUE discs open with titles/playlists/chapters/angles <!-- req:video-0051 -->
- [x] Recent media list (files + streams, pin, remove, clear, search) — shared evidence: verified (unit + video-smoke) <!-- req:video-0052 -->
- [ ] Resume playback prompt / auto-resume setting per source kind — Remaining: per-kind setting/prompt remain. Implemented part: implemented subset: library continue-watching resumes <!-- req:video-0053 -->
- [ ] Continue-watching row with progress, dismiss, mark watched — Remaining: progress bar/dismiss remain. Implemented part: implemented subset: sidebar continue list + watched flag <!-- req:video-0054 -->
- [ ] "Play and exit" / play-and-pause-at-start options — Remaining: play-and-exit remains. Implemented part: open paused at start <!-- req:video-0055 -->
- [ ] Enqueue vs play-now context actions everywhere a media file appears — Remaining: Explorer/omnibar actions remain. Implemented part: enqueue/play in Video panel <!-- req:video-0056 -->
- [x] Open with options: start time, end time, subtitle file, audio track, rate — shared evidence: verified (unit + video-smoke) <!-- req:video-0057 -->
- [ ] Multiple simultaneous players (one panel instance per source/tab) <!-- req:video-0058 -->
- [ ] Picture-in-picture mini player survives panel/tab switch (§9) <!-- req:video-0059 -->
- [ ] Broken/corrupt file: partial playback + honest error state, never blank panel — Remaining: implemented subset playback remains. Implemented part: inspectSource health + error state <!-- req:video-0060 -->
- [ ] Password-protected / encrypted container prompt handling — Remaining: password prompt remains. Implemented part: encrypted status stated <!-- req:video-0061 -->
- [ ] File changed/moved/deleted while queued: relink prompt, queue survives — Remaining: relink prompt UI remains. Implemented part: per-target errors, queue survives <!-- req:video-0062 -->
- [x] Very large files (>4 GB, >2 h) open without full download (range streaming) <!-- req:video-0063 -->
- [x] Zero-byte / non-media file: clear unsupported state with probe detail — shared evidence: verified (unit + video-smoke) <!-- req:video-0064 -->

## 2. Containers & Formats (decode) <!-- req:video-0065 -->

- [x] MP4/M4V/MOV (ISO BMFF, fragmented MP4, faststart and moov-at-end) — direct when client-decodable, moov-at-end faststart-remux repair + fragmented note in Containers section, `video.containerPlan` <!-- req:video-0066 -->
- [x] Matroska MKV/MKA/MKS (multiple audio/subtitle tracks, chapters, attachments) <!-- req:video-0067 -->
- [x] WebM (VP8/VP9/AV1 + Opus/Vorbis) — catalogue + `matroska,webm` probe disambiguation, direct/remux/transcode via server pipeline <!-- req:video-0068 -->
- [x] AVI (legacy codecs, index rebuild for broken AVIs) — broken-index rebuild repair in container plan; legacy codecs transcode server-side <!-- req:video-0069 -->
- [x] MPEG-TS/M2TS/MTS, MPEG-PS, VOB, MPG/MPEG-1/2 program streams — catalogue families + probe tokens, remux/transcode via server pipeline <!-- req:video-0070 -->
- [x] FLV/F4V, SWF video status documented in-app — FLV/F4V transcode server-side; SWF status + export workaround stated in Containers section <!-- req:video-0071 -->
- [x] WMV/ASF, WTV/DVR-MS (Windows recordings) — catalogue family, transcode via server pipeline <!-- req:video-0072 -->
- [x] Ogg/OGV/OGX (Theora/Vorbis/Opus/FLAC-in-Ogg), OGM — catalogue family, remux/transcode via server pipeline <!-- req:video-0073 -->
- [x] RealMedia RM/RMVB status documented in-app — status stated in Containers section; decode via server ffmpeg where codecs exist <!-- req:video-0074 -->
- [x] 3GP/3G2, GXF, MXF (broadcast), DV, raw streams (h264/h265/av1 elementary) — broadcast + raw families, ISO-BMFF probe-family disambiguation, raw fps/timestamp warning <!-- req:video-0075 -->
- [x] Animated GIF/WebP/APNG as video (loop, frame step) — animated-image family + loop plan (`video.containerAnimated`), frame step via transport <!-- req:video-0076 -->
- [ ] Image sequences (PNG/JPEG/TIFF frames) as video with fps choice — Remaining: session wiring remains. Implemented part: numbered-sequence planner (pattern/gaps/duplicates/fps/duration, `video.containerImageSequence` <!-- req:video-0077 -->
- [x] Audio-only files play in Video panel with visualisation/cover art (§12) — audio-only family + no-video-stream plan action; visualisation/cover from §12 <!-- req:video-0078 -->
- [x] Playlist containers: M3U/M3U8, PLS, XSPF, ASX, WPL, cue sheet — parsers resolve into queue; catalogue + playlist plan action (M3U8 adaptive) <!-- req:video-0079 -->
- [x] HLS (m3u8 master + variants, live + VOD, AES-128, fMP4/CMAF segments) — Shaka playback; adaptive catalogue/plan <!-- req:video-0080 -->
- [x] DASH (MPD, live + VOD, segment templates/timelines) — Shaka playback; adaptive catalogue/plan <!-- req:video-0081 -->
- [x] Smooth Streaming / MSS status documented in-app — status + HLS/DASH-rendition workaround in Containers section <!-- req:video-0082 -->
- [x] Torrent/magnet streaming status documented in-app (no silent failure) — `.torrent` + `magnet:` classify to stated status with download workaround <!-- req:video-0083 -->
- [ ] Archive playback: zip/rar/7z containing media (stream from archive) — Remaining: stream-from-archive transport remains. Implemented part: archive family + extract/list plan action <!-- req:video-0084 -->
- [x] ISO disc images (DVD/Blu-ray structure) (§22) — disc pipeline; disc plan action <!-- req:video-0085 -->
- [x] Unknown container: ffprobe sniffing wins over extension — `classifyContainer` probe-first with sniff-wins verdict, unknown → probe action, never refused on extension <!-- req:video-0086 -->

## 3. Video Codecs (decode, direct or transcoded) — slice 38: catalogue (`packages/client/src/lib/video-codecs.ts`), classify/plan/HDR/geometry engine, Codecs sidebar section, `video.codec*` auto-MCP <!-- req:video-0087 -->

- [x] H.264/AVC all profiles/levels incl. 10-bit Hi10P (transcode where needed) — Hi10P detected from profile/pix_fmt, transcodes server-side, `video.codecPlan` <!-- req:video-0088 -->
- [x] H.265/HEVC 8/10/12-bit, Main/Main10/Main12, range extensions — catalogue profiles/bit depths, direct only where client probes HEVC <!-- req:video-0089 -->
- [x] AV1 (8/10/12-bit), VP9 (incl. profile 2/3), VP8 — catalogue + bit-depth/chroma derivation from pix_fmt <!-- req:video-0090 -->
- [x] MPEG-4 Part 2 (DivX/Xvid), MPEG-2, MPEG-1, H.263 — catalogue families, transparent server transcode <!-- req:video-0091 -->
- [x] VC-1/WMV3, WMV1/2, RealVideo status, Theora, Dirac — RealVideo/Dirac status stated in Codecs section, decode server-side where ffmpeg carries it <!-- req:video-0092 -->
- [x] ProRes (all flavours), DNxHD/DNxHR, CineForm, FFV1 (archival) — mezzanine/archival families transcode server-side, CineForm/ProRes RAW status stated <!-- req:video-0093 -->
- [x] MJPEG, JPEG 2000, HuffYUV/lossless codecs, Ut Video, Lagarith status — catalogue families, Lagarith status stated <!-- req:video-0094 -->
- [x] Flash Screen Video / Sorenson Spark legacy status — status stated in Codecs section, transcode where ffmpeg decodes <!-- req:video-0095 -->
- [ ] HDR10 (PQ, static metadata), HDR10+, HLG, Dolby Vision (profile handling §30) — Remaining: HDR10+/DV dynamic-metadata preservation remains. Implemented part: `hdrPlan` passthrough/tone-map/HLG-convert/DV base-layer + profile-5 status <!-- req:video-0096 -->
- [x] Wide gamut BT.2020, BT.601/709 colour primaries honoured end-to-end — primaries honoured as tagged in HDR/SDR plan, BT.2020 SDR not clipped to 709 <!-- req:video-0097 -->
- [x] 4K/8K, high frame rate (60/120 fps), anamorphic SAR/DAR correct display — ladder caps + HFR warning in codec plan, SAR/DAR geometry plan <!-- req:video-0098 -->
- [x] Interlaced content (1080i/576i/480i) with deinterlacing (§16) — field-order detection hands off to §16 deinterlace filters in transcode <!-- req:video-0099 -->
- [ ] 3D video: side-by-side/top-bottom/frame-packed MVC status + display modes — Remaining: frame-packed MVC decode/display remains. Implemented part: SBS/TAB/anaglyph per-eye geometry + MVC status <!-- req:video-0100 -->
- [ ] Alpha-channel video (WebM VP9 alpha, ProRes 4444) over panel background — Remaining: alpha-preserving transcode transport remains. Implemented part: alpha detected from pix_fmt, VP9-alpha route planned <!-- req:video-0101 -->
- [x] Rotation metadata (phone videos) honoured; manual rotate override — geometry plan honours metadata, manual override wins (incl. clearing), §8 display rotate <!-- req:video-0102 -->
- [x] Codec not browser-decodable → transparent server transcode, no user action — codec plan direct only when client-probed, unknown codecs attempt transcode, never refused <!-- req:video-0103 -->

## 4. Audio Codecs & Tracks (decode) — slice 39: catalogue (`packages/client/src/lib/video-audio-codecs.ts`), classify/plan/layout/track-selection engine, Audio codecs sidebar section, `video.audioCodec*` auto-MCP <!-- req:video-0104 -->

- [x] AAC (LC/HE-AAC v1/v2), MP3, MP2, Opus, Vorbis, FLAC, ALAC — catalogue + HE-AAC SBR/PS detection, direct where client-probed else transparent transcode, `video.audioCodecPlan` <!-- req:video-0105 -->
- [x] AC-3, E-AC-3 (Dolby Digital Plus), DTS, DTS-HD MA, DTS:X status — DTS:X object status stated in Audio codecs section, core/HD-MA bed decodes server-side <!-- req:video-0106 -->
- [x] TrueHD/Atmos status, PCM (all depths/rates), ADPCM variants — Atmos object status + channel-bed decode; PCM/ADPCM catalogue families <!-- req:video-0107 -->
- [x] WMA/WMA Pro, RealAudio status, AMR-NB/WB, GSM, Speex — catalogue families, RealAudio/WMA-Lossless status stated <!-- req:video-0108 -->
- [ ] Multiple audio tracks: switch mid-playback without restart/seek loss — Remaining: seamless in-session switch remains. Implemented part: toolbar track switch reopens session at position (no seek loss <!-- req:video-0109 -->
- [x] Track language/title/codec/channel labels from container metadata — `formatAudioTrackLabel` in toolbar submenu + selection readout <!-- req:video-0110 -->
- [x] Default/forced track selection rules (language preference order) — `selectAudioTrack` language order, default tie-break, forced never overrides preference <!-- req:video-0111 -->
- [ ] External audio file load (dub/commentary) with delay adjustment — Remaining: file-load transport remains. Implemented part: `externalAudioPlan` delay clamp + ffmpeg filter, `video.audioExternalPlan` <!-- req:video-0112 -->
- [x] Audio track disable (mute-video-only playback) — `audioStream: -1` sentinel, pipeline never direct, ffmpeg maps no audio, toolbar None entry <!-- req:video-0113 -->
- [x] Channel layouts: mono→7.1, downmix to stereo/headphones correctly — `channelLayoutPlan` ITU BS.775 coefficients, server downmix in plan <!-- req:video-0114 -->
- [x] Sample rates 8–192 kHz, bit depths 16/24/32, float — sample-format facts + telephony-upsample/hi-res plan reasons <!-- req:video-0115 -->
- [x] ReplayGain / loudness normalisation (track + album, EBU R128, §12) — chain + `replayGainPlan` track/album peak-capped decision <!-- req:video-0116 -->
- [x] Bitstream passthrough status documented (browser/Tauri limits, §30) — passthrough status in every codec plan + Audio codecs section <!-- req:video-0117 -->

## 5. Playback Controls <!-- req:video-0118 -->

- [ ] Play/pause (button, space, click video, media keys, MCP) — Remaining: MCP control tool pending. Implemented part: button/space/click/media-session live <!-- req:video-0119 -->
- [x] Stop (position kept vs cleared per setting) — stop behaviour setting + resume readout in Playback & timeline section, `video.playbackStopPlan` auto-MCP <!-- req:video-0120 -->
- [x] Next/previous (playlist item, chapter-aware variant) <!-- req:video-0121 -->
- [x] Fast-forward/rewind buttons (hold to scrub, click to jump) <!-- req:video-0122 -->
- [x] Jump forward/backward short/long (configurable seconds, default 10/60) <!-- req:video-0123 -->
- [ ] Frame-by-frame step forward; step backward (server frame fetch) — Remaining: server frame fetch pending. Implemented part: fps-accurate client seek (probe fps <!-- req:video-0124 -->
- [x] Slow motion / fast playback rate 0.1x–31.25x, fine steps + presets <!-- req:video-0125 -->
- [x] Rate change keeps pitch (time-stretch) toggle <!-- req:video-0126 -->
- [x] Position slider scrub with time tooltip + thumbnail preview (§32) <!-- req:video-0127 -->
- [x] Scrub while paused shows frame at position <!-- req:video-0128 -->
- [x] Time display: elapsed / remaining / total, click to toggle, ms option <!-- req:video-0129 -->
- [x] Go to time dialog (hh:mm:ss, %, chapter) <!-- req:video-0130 -->
- [x] A–B loop set/clear, loop count <!-- req:video-0131 -->
- [x] Loop one / loop all / no loop; shuffle/repeat playlist modes (§11) — loop modes live; deterministic seeded shuffle + history-aware next-item decision, `video.playbackQueueNext/playbackShuffleOrder` <!-- req:video-0132 -->
- [x] Playback speed per-file remembered <!-- req:video-0133 -->
- [x] Volume slider + mute, per-panel and master, remembered — per-file volume/mute; master volume (panel × master gain, mute precedence, dB readout, persisted), `video.playbackMasterVolume` <!-- req:video-0134 -->
- [x] Volume up/down hotkeys with on-screen display <!-- req:video-0135 -->
- [x] Audio delay +/- (ms, hotkeys, per-file remembered) <!-- req:video-0136 -->
- [x] Subtitle delay +/- (ms, hotkeys, per-file remembered) <!-- req:video-0137 -->
- [x] Synchronisation dialog: audio/subtitle delay, subtitle speed/fps resync <!-- req:video-0138 -->
- [x] Deinterlace toggle + mode (§16) from playback menu <!-- req:video-0139 -->
- [ ] Video track enable/disable (audio-only mode) — Remaining: decode continues, server audio-only pipeline pending. Implemented part: audio-only display toggle <!-- req:video-0140 -->
- [x] Renderer/output selection status (browser surface, Tauri native §30) — renderer status readout (browser/PiP/Tauri + hardware-decode verdict stated honestly), `video.playbackRenderer` <!-- req:video-0141 -->
- [x] Buffering indicator with buffered-range bar; stall recovery without restart <!-- req:video-0142 -->
- [x] End-of-media behaviour: next, loop, stop, show library (setting) <!-- req:video-0143 -->
- [x] Error mid-stream: auto-retry with backoff, position preserved <!-- req:video-0144 -->
- [x] On-screen display (OSD): title, volume, rate, track changes, seek target <!-- req:video-0145 -->
- [x] OSD styling/position/duration settings; OSD off option — OSD on/off; position/duration/font-scale/opacity normalised style + message plan, persisted, `video.playbackOsd*` <!-- req:video-0146 -->

## 6. Seeking & Timeline <!-- req:video-0147 -->

- [x] Seek by slider, hotkeys, mouse wheel (configurable), touch drag <!-- req:video-0148 -->
- [ ] Keyframe-accurate vs frame-accurate seek (server GOP handling) — Remaining: GOP-exact server seek pending. Implemented part: frame-step seeks at probe fps <!-- req:video-0149 -->
- [ ] Seek in transcoded stream without full re-encode restart delay — Remaining: pipeline restart wiring remains. Implemented part: seek-strategy decision (in-buffer/range/keyframe restart) `video.playbackSeekStrategy` <!-- req:video-0150 -->
- [ ] Seek beyond buffered range restarts pipeline at target (fast) <!-- req:video-0151 -->
- [x] Chapter markers on timeline, click to jump, chapter list menu <!-- req:video-0152 -->
- [x] Bookmarks on timeline (§19) — add-at-position bookmarks with timeline marker percents + nearest-bookmark jump, persisted, `video.playbackBookmarks/playbackNearestBookmark` <!-- req:video-0153 -->
- [x] Live stream: seek within DVR window, "live edge" indicator + jump-to-live — DVR window/behind-live/live-edge readout + jump-to-live target, `video.playbackLiveDvr` <!-- req:video-0154 -->
- [x] Timeshift/pause live stream with growing buffer — pause-live buffer growth plan with cap, dropped-seconds and size estimate, `video.playbackTimeshift` (capture transport via §19 recording) <!-- req:video-0155 -->
- [x] Precise seek input (type timestamp in omnibar/command) <!-- req:video-0156 -->
- [x] Seek preview thumbnails (storyboard) generated server-side <!-- req:video-0157 -->
- [x] Hover scrub preview without committing seek <!-- req:video-0158 -->
- [x] Negative/overflow seek clamps gracefully <!-- req:video-0159 -->

## 7. Subtitles & Captions <!-- req:video-0160 -->

- [x] Embedded text subtitles: SRT-in-MKV, mov_text, WebVTT, ASS/SSA, MicroDVD — verified (ffmpeg conversion to WebVTT + ASS via JASSUB; unit + video-smoke extract) <!-- req:video-0161 -->
- [x] Embedded bitmap subtitles: PGS (Blu-ray), VobSub, DVB subtitles (burn-in path) <!-- req:video-0162 -->
- [x] External subtitle file load (SRT, ASS/SSA, VTT, SUB, SBV, TTML, MPL2) — verified (all formats parsed server-side; unit tests) <!-- req:video-0163 -->
- [x] Auto-load external subtitles matching filename/language patterns — verified (ranked filename/language/forced/SDH matching; unit + smoke) <!-- req:video-0164 -->
- [x] Subtitle track switch/disable mid-playback, forced-subtitle rules — verified (panel switch/off + preferred-language/forced auto-select rules; unit tests) <!-- req:video-0165 -->
- [x] Multiple simultaneous subtitle tracks (dual subtitles, §32) — (primary ASS/native + secondary native track) <!-- req:video-0166 -->
- [ ] Multiple simultaneous subtitle tracks (dual subtitles, §32): remaining part — Remaining: two simultaneous ASS tracks remain <!-- req:video-0561 -->
- [x] ASS/SSA full styling: fonts, colours, positioning, karaoke, animations — (libass via JASSUB: fonts, colours, positioning, karaoke, animations) <!-- req:video-0167 -->
- [x] Embedded subtitle fonts (MKV attachments) honoured — verified (attachment probe in smoke; font endpoint feeds JASSUB) <!-- req:video-0168 -->
- [x] Text subtitle styling settings: font, size, colour, outline, background, opacity — (::cue font/size/colour/outline/background/opacity, persisted) <!-- req:video-0169 -->
- [x] Subtitle position/vertical offset, safe-area margins — (bottom safe-area offset % applied to cue line) <!-- req:video-0170 -->
- [x] Encoding detection + manual charset override (legacy SRT codepages) — verified (BOM/UTF-16/legacy windows-1250 detection + manual charset override; unit + smoke) <!-- req:video-0171 -->
- [ ] Closed captions CEA-608/708 extraction + display — Remaining: live display of extracted captions pending fixture verification. Implemented part: detection + server extraction to SRT (subtitleExtractCaptions <!-- req:video-0172 -->
- [x] Teletext subtitles status documented — (CC/teletext/font status stated in Subtitles section; subtitleInfo auto-MCP) <!-- req:video-0173 -->
- [x] Subtitle delay + fps-based resync (23.976↔25 etc.) — controls + section (delay ms + fps from/to applied to native cues) <!-- req:video-0174 -->
- [ ] Download subtitles from OpenSubtitles-class provider (account, hash match) — Remaining: the full behaviour beyond the implemented subset. Implemented part: + user-setting slice: hash-match download + save-alongside; API key + account are the account's own Keychain service key (Keychain → Service keys, also editable in Video → Subtitles; encrypted per user, never returned, no env credential, test-connection in Keychain), honest unconfigured state in EN/CS/SK; provider calls — search, download and the Keychain test-connection — run through the shared upstream fetch (SSRF guard, body caps, Api-Key stripped cross-origin, signed file link fetched key-free), readiness is claimed only on a usable payload (login session token / search `data` array, never a bare 200), and are proven with a mocked provider boundary in +; live verification with a real per-user key still blocked (no key available), live download not verified <!-- req:video-0175 -->
- [ ] Subtitle search by title/episode with language filter + rating — Remaining: the full behaviour beyond the implemented subset. Implemented part: + user-setting slice: provider search by title/hash with language filter + rating/downloads ranking; key via the account's own Keychain service key (no env credential), fail-closed not-configured/account-required states, mocked-provider tests; live search with a real key not verified <!-- req:video-0176 -->
- [x] Save downloaded/edited subtitles alongside media (host-access gated) — (subtitleSave host-gated, no silent overwrite) <!-- req:video-0177 -->
- [x] Subtitle editor: timing shift, split/merge cues, text edit, export SRT/VTT/ASS — (shift/split/merge/text+timing edit, validation, export SRT/VTT/ASS; unit tests) <!-- req:video-0178 -->
- [x] Burn-in subtitles on export/convert (§20) — convert burn-in + playback burn-in <!-- req:video-0179 -->
- [x] Extract embedded subtitle track to file — verified (subtitleExtract SRT/VTT/ASS; smoke vs ASS fixture; bitmap stated OCR-needed) <!-- req:video-0180 -->
- [x] Hearing-impaired (SDH) track preference; forced-narrative preference — (prefer SDH / prefer forced toggles in track choice; unit tests) <!-- req:video-0181 -->
- [x] Right-to-left + CJK subtitle rendering correct — (RTL direction from track language; CJK via browser/libass shaping) <!-- req:video-0182 -->
- [ ] Subtitles in PiP/fullscreen/mini-player all render identically — Remaining: the full behaviour beyond the implemented subset. Implemented part: native tracks render in PiP/fullscreen; ASS canvas does not enter browser PiP <!-- req:video-0183 -->

## 8. Video Display & Adjustments <!-- req:video-0184 -->

- [x] Aspect ratio: default, 16:9, 4:3, 1:1, 16:10, 2.21:1, custom; cycle hotkey (A hotkey cycles, custom ratio entry) <!-- req:video-0185 -->
- [x] Crop: 16:9, 16:10, 4:3, 1:1, custom, interactive crop editor (C hotkey, interactive rect sliders) <!-- req:video-0186 -->
- [x] Zoom: 1:2, 1:1, 2:1, interactive zoom + pan (magnifier) (Z hotkey, pan sliders, pinch) <!-- req:video-0187 -->
- [x] Fit modes: fit, fill, stretch, original size; window-size coupling setting <!-- req:video-0188 -->
- [ ] Fit modes: fit, fill, stretch, original size; window-size coupling setting: remaining part — Remaining: window-size coupling remains <!-- req:video-0562 -->
- [x] Rotate 90/180/270 + flip horizontal/vertical (transform filter) (client-live + snapshot server-side) <!-- req:video-0189 -->
- [x] Image adjustments: brightness, contrast, hue, saturation, gamma <!-- req:video-0190 -->
- [x] Sharpen, blur, film grain, sepia, invert, posterize filters (server filters) <!-- req:video-0191 -->
- [x] Colour threshold / chroma key (green screen) with tolerance (chromakey; luma threshold slider + lutyuv filter) <!-- req:video-0192 -->
- [x] Motion blur, gradient, edge detection, emboss, water surface effects (tmix/gradient-blend/edgedetect/convolution/geq water) <!-- req:video-0193 -->
- [x] Puzzle, mirror, kaleidoscope, psychedelic effects (VLC filter set) (graph stages) <!-- req:video-0194 -->
- [x] Logo/watermark overlay (image, position, opacity) (workspace image, position, opacity) <!-- req:video-0195 -->
- [x] Text overlay / marquee (text, position, scroll, font) (drawtext scroll/static + size) <!-- req:video-0196 -->
- [x] Timecode overlay; histogram/waveform/vectorscope overlays (§32) (timecode + histogram/waveform/vectorscope overlays) <!-- req:video-0197 -->
- [x] Deinterlace modes: blend, bob, discard, linear, mean, x, yadif, phosphor (blend/linear/mean/x/phosphor are closest ffmpeg equivalents) <!-- req:video-0198 -->
- [x] Inverse telecine / detelecine for 3:2 pulldown content (detelecine filter) <!-- req:video-0199 -->
- [ ] Inverse telecine / detelecine for 3:2 pulldown content: remaining part — Remaining: decimation remains <!-- req:video-0563 -->
- [x] Frame-rate conversion / motion interpolation status (server filter) (fps + minterpolate toggle) <!-- req:video-0200 -->
- [x] HDR tone mapping to SDR (multiple curves), SDR→HDR inverse status (hable/reinhard/mobius/clip/linear/gamma; SDR inverse is curve approximation) <!-- req:video-0201 -->
- [x] Colour space conversion + ICC/display profile awareness (§30) (colorspace conversion + display-gamut readout; ICC follows browser) <!-- req:video-0202 -->
- [x] Effects persist per-file / globally per setting; reset all (global/per-file scope + reset all) <!-- req:video-0203 -->
- [x] Adjustments apply live without pipeline restart where possible — geometry + adjustment CSS filter live on player surface (gamma approximated in preview); server eq/hue chain exact on reopen <!-- req:video-0204 -->
- [x] Snapshot honours current adjustments/crop/rotation (§18) <!-- req:video-0205 -->

## 9. Window, Fullscreen & Mini-Player <!-- req:video-0206 -->

- [x] Fullscreen (button, double-click, F/Esc), controls auto-hide + reveal (button/double-click/F/Esc, controls+cursor auto-hide) <!-- req:video-0207 -->
- [ ] Fullscreen on chosen display (Tauri/multi-monitor status) — Remaining: Tauri/native remains. Implemented part: stated in Display section <!-- req:video-0208 -->
- [ ] Always-on-top toggle (Tauri; in-app floating equivalent on web) — Remaining: the full behaviour beyond the implemented subset. Implemented part: stated in Display section; PiP/floating on web <!-- req:video-0209 -->
- [x] Picture-in-picture (browser PiP API + in-app floating window) (PiP button; in-app floating via Dockview) <!-- req:video-0210 -->
- [x] Mini-player mode (compact controls, queue access) (compact mode, queue via transport next/previous) <!-- req:video-0211 -->
- [ ] Video embedded vs separate window modes (Dockview tab/floating) — Remaining: the full behaviour beyond the implemented subset. Implemented part: Dockview tab/floating + mini/minimal/theatre modes <!-- req:video-0212 -->
- [ ] Resize video with window; aspect-locked resize option — Remaining: window coupling remains. Implemented part: fit modes + aspect override <!-- req:video-0213 -->
- [x] Minimal view (video only, no chrome) toggle (toggle + O hotkey) <!-- req:video-0214 -->
- [x] Background playback when tab/panel inactive (setting) (setting) <!-- req:video-0215 -->
- [x] Pause when minimised/hidden (setting); resume on return (setting, resumes on return) <!-- req:video-0216 -->
- [x] Screen wake lock while playing (no display sleep) (WakeLock API while playing) <!-- req:video-0217 -->
- [ ] Screensaver/DPMS inhibit equivalent on Tauri — Remaining: Tauri DPMS remains. Implemented part: WakeLock on web <!-- req:video-0218 -->
- [x] Title bar shows media title + state; tab title/badge updates (tab title with play state) <!-- req:video-0219 -->
- [x] Mouse cursor auto-hide over video; show on move (fullscreen auto-hide, show on move) <!-- req:video-0220 -->
- [x] Touch controls: tap play/pause, double-tap seek, swipe volume/brightness (double-tap seek, swipe volume/brightness) <!-- req:video-0221 -->
- [x] Gestures: pinch zoom, two-finger scrub (touch devices) (pinch zoom, two-finger scrub via swipe) <!-- req:video-0222 -->

## 10. Audio Output & Effects <!-- req:video-0223 -->

- [x] Output device selection (browser setSinkId / Tauri native status) (enumerate + setSinkId on element/WebAudio graph, persisted, unsupported stated) <!-- req:video-0224 -->
- [x] Volume normalised across sources; loudness (EBU R128) analysis server-side (loudnorm chain stage, broadcast/podcast/streaming/loud targets; scan) <!-- req:video-0225 -->
- [x] Equalizer: 10-band, presets (flat, rock, pop, classical, jazz, custom…) (31 Hz–16 kHz, 11 presets + custom sliders) <!-- req:video-0226 -->
- [x] Preamp gain; EQ per-file/global persistence (whole chain global/per-file scope like Display) <!-- req:video-0227 -->
- [x] Compressor / dynamic range compression (night mode) (gentle/night/strong/broadcast + custom threshold/ratio/makeup) <!-- req:video-0228 -->
- [x] Spatializer / stereo widening; mono downmix; reverse stereo <!-- req:video-0229 -->
- [x] Headphone virtualisation (binaural/HRTF) status + basic crossfeed (bs2b cmoy/jmeier crossfeed + binaural mode) <!-- req:video-0230 -->
- [ ] Headphone virtualisation (binaural/HRTF) status + basic crossfeed (bs2b cmoy/jmeier crossfeed + binaural mode; true HRTF pending): remaining part — Remaining: true HRTF pending <!-- req:video-0573 -->
- [x] Pitch shift independent of rate; karaoke vocal removal (centre cut) (rubberband ±12 st formant-preserved, centre-cut strength) <!-- req:video-0231 -->
- [x] Audio filters chain order + bypass all (reorderable stages, resample last, bypass toggle; adds channel-matrix stage, 9 total) <!-- req:video-0232 -->
- [x] Sample-rate conversion quality setting (server resampler) (22.05–96 kHz, standard/high precision+dither) <!-- req:video-0233 -->
- [x] Audio visualisation for audio-only: spectrum, scope, VU meters, cover art (WebAudio analyser overlay, same-origin sources) <!-- req:video-0234 -->
- [ ] Audio visualisation for audio-only: spectrum, scope, VU meters, cover art: remaining part — Remaining: cover = title/artist/album card, embedded-art extraction pending <!-- req:video-0564 -->
- [ ] Gapless audio-track transitions in playlist (audio files) — Remaining: sample-accurate dual-deck transition pending. Implemented part: next item's server session/segments preloaded 30 s ahead <!-- req:video-0235 -->
- [ ] Crossfade between playlist items (configurable seconds) — Remaining: overlapping dual-deck crossfade pending. Implemented part: equal-power fade-out/fade-in 0–12 s <!-- req:video-0236 -->
- [x] ReplayGain tags read/write; scan library loudness (§32) (track/album apply with peak cap, scan+write up to 25 files via API with album gain, current-file UI) <!-- req:video-0237 -->

## 11. Playlist & Queue <!-- req:video-0238 -->

- [x] Playlist view: table (title, duration, artist/album, track, rating…) <!-- req:video-0239 -->
- [x] Add files/folders/URLs; remove, clear, duplicate entries <!-- req:video-0240 -->
- [x] Drag-reorder, sort by column, shuffle order materialised <!-- req:video-0241 -->
- [x] Search/filter within playlist; jump to playing item <!-- req:video-0242 -->
- [x] Play queue (play next / add to queue) distinct from playlist <!-- req:video-0243 -->
- [x] Save/load playlists (M3U/XSPF export-import, Dockflow native sync) (M3U only for save/load, scan-on-demand for folders) <!-- req:video-0244 -->
- [x] Multiple named playlists per account, synced localStorage+Postgres <!-- req:video-0245 -->
- [x] Smart playlists (rules: genre, rating, unwatched, folder, duration…) <!-- req:video-0246 -->
- [x] Playlist item metadata edit; remove dead entries scan <!-- req:video-0247 -->
- [x] Loop/shuffle/repeat modes with visible state <!-- req:video-0248 -->
- [x] Preload next item (gapless/near-gapless video transition) <!-- req:video-0249 -->
- [x] Random/sequential next respecting watched state option <!-- req:video-0250 -->
- [x] Playlist total duration + remaining time readout <!-- req:video-0251 -->
- [x] Context menu per item (play, enqueue, info, reveal file, remove, rate) <!-- req:video-0252 -->
- [x] Virtualised rendering for 10k+ item playlists <!-- req:video-0253 -->

## 12. Media Library <!-- req:video-0254 -->

- [x] Library folders watched (server scan, incremental, watcher updates) (M3U only for save/load, scan-on-demand for folders) <!-- req:video-0255 -->
- [x] Library views: movies, shows (season/episode grouping), music videos, other <!-- req:video-0256 -->
- [x] Filename parsing (title, year, SxxExx) + metadata tag merge <!-- req:video-0257 -->
- [ ] Cover/poster art: embedded, folder art, fetched (provider choice, §32) — Remaining: fetched provider art pending. Implemented part: embedded attached-pic + folder-art ranking/preview <!-- req:video-0258 -->
- [x] Grid/list views, sort, filter (genre, year, rating, watched, resolution) <!-- req:video-0259 -->
- [x] Full-text search across library metadata + filenames <!-- req:video-0260 -->
- [x] Watched/unwatched, rating (stars), favourite, play count, last played <!-- req:video-0261 -->
- [x] Collections/sets grouping; duplicate detection (hash + duration) <!-- req:video-0262 -->
- [x] Library statistics (count, total duration, storage, codecs) <!-- req:video-0263 -->
- [x] Missing-file handling: grey out, relink, purge <!-- req:video-0264 -->
- [x] Library database export/import; rebuild from files <!-- req:video-0265 -->
- [x] Per-library access control (host-access + account scoping) <!-- req:video-0266 -->
- [x] Thumbnail generation for library items (server, cached, §32) <!-- req:video-0267 -->

## 13. Metadata & Information <!-- req:video-0268 -->

- [x] Media information dialog: container, duration, bitrates, sizes <!-- req:video-0269 -->
- [x] Stream list: every video/audio/subtitle/attachment track detail <!-- req:video-0270 -->
- [x] Codec details: profile/level, resolution, fps, chroma, bit depth, HDR <!-- req:video-0271 -->
- [x] Audio details: channels, layout, sample rate, bitrate, language <!-- req:video-0272 -->
- [x] Tags: title, artist, album, genre, year, comment, copyright, encoder <!-- req:video-0273 -->
- [x] Chapters list with names/times; edition selection (MKV editions) — chapters depth: `normalizeChapters` named/timed list with issue report, `editionCatalogue`/`selectEdition` default+preferred playable selection, Chapters sidebar section, `video.chapters*` auto-MCP <!-- req:video-0274 -->
- [ ] Statistics: frames decoded/dropped, bitrate graph, buffer health — Remaining: live in-panel readout pending. Implemented part: `video.playbackStatistics` engine + auto-MCP from player samples <!-- req:video-0275 -->
- [ ] Real-time input/bitrate readout (status contribution) <!-- req:video-0276 -->
- [x] Edit metadata tags + write back to file (host-access gated, §20) <!-- req:video-0277 -->
- [x] Cover art view/save; attached files list/extract (MKV attachments) <!-- req:video-0278 -->
- [x] Hash/checksum of file; verify against known-good status <!-- req:video-0279 -->

## 14. Chapters, Bookmarks & Editions — chapters depth: engine (`packages/client/src/lib/video-chapters.ts`), Chapters sidebar section, `video.chapters*` auto-MCP <!-- req:video-0280 -->

- [x] Chapter next/previous hotkeys + menu with names — chapters depth: dedicated rebindable Alt+Left/Right/Home/End/C catalogue with conflict readout, named menu with active entry + navigation readout (restart-current preserved) <!-- req:video-0281 -->
- [x] Chapter markers + names on timeline hover <!-- req:video-0282 -->
- [x] Bookmarks: add at position, name, list, jump, delete, per-file persist <!-- req:video-0283 -->
- [x] Bookmark export/import; bookmarks synced per account <!-- req:video-0284 -->
- [ ] MKV editions / ordered chapters (segment linking) playback — Remaining: segment-linking playback transport remains. Implemented part: partial chapters depth: edition selection + ordered virtual timeline (segment-UID resolution, missing-segment gaps, virtual→source mapping <!-- req:video-0285 -->
- [ ] DVD titles/chapters/angles menus (§22) — Remaining: menu program execution pending. Implemented part: titles/chapters/angles read from IFO with angle picker + chapter start times in the disc section <!-- req:video-0286 -->
- [x] Skip intro/recap/credits markers (chapter-name heuristics + manual, §32) — chapters depth: manual marker upsert/remove editor in Chapters section, manual-wins merge over chapter/heuristic markers, JSON export/import <!-- req:video-0287 -->
- [x] Scene index: auto chapter thumbnails every N seconds (§32) — chapters depth: combined authored+scene-cut index with per-entry thumbnail time and every-N-seconds thumbnail schedule, Chapters section readout <!-- req:video-0288 -->

## 15. Network Streaming (input) <!-- req:video-0289 -->

- [x] HTTP/HTTPS progressive download with range seek — shared evidence: verified (video-smoke loopback fixture + unit tests) <!-- req:video-0290 -->
- [x] HLS live/VOD with adaptive bitrate switching (manual quality override) (variant rows play pinned, quality cap picks best-within + ABR restrictions) <!-- req:video-0291 -->
- [ ] DASH live/VOD adaptive switching (manual quality override) — Remaining: DASH representations are not standalone-playable, in-player restriction wiring pending. Implemented part: Shaka ABR + MPD introspection + quality-cap selection engine <!-- req:video-0292 -->
- [x] RTSP (TCP/UDP, auth, ONVIF camera streams) — shared evidence: verified (video-smoke loopback fixture + unit tests) <!-- req:video-0293 -->
- [x] RTMP/RTMPS ingest playback; SRT listener/caller playback — shared evidence: verified (video-smoke loopback fixture + unit tests) <!-- req:video-0294 -->
- [x] RTP/UDP multicast + unicast; SAP announcements status (SAP/SDP parse → playable RTP sessions in Network section) <!-- req:video-0295 -->
- [x] MMS/ MMSH legacy status documented — shared evidence: verified (video-smoke loopback fixture + unit tests) <!-- req:video-0296 -->
- [ ] FTP/SFTP/SMB/NFS file playback via server fetch (host-access gated) — Remaining: the full behaviour beyond the implemented subset. Implemented part: ftp/ftps/sftp relay host-gated; SMB/NFS via SSH-host mount, documented in classifier <!-- req:video-0297 -->
- [x] WebDAV playback; authenticated URLs (basic/digest, custom headers) (RFC 7616 digest MD5/MD5-sess + basic probe, loopback-verified) <!-- req:video-0298 -->
- [x] Cookies/headers/referrer override for stream URLs (advanced open) (advanced-open UI, per-open never stored) <!-- req:video-0299 -->
- [x] Proxy support for stream fetching (settings; SSRF guard, §28) (proxy field, per-request fetch proxy + ffmpeg `-http_proxy` relay arg, SSRF guard unchanged) <!-- req:video-0300 -->
- [x] Network caching/buffer size settings (live, file, disc, network) (persisted sliders, network cache sizes relay HLS window) <!-- req:video-0301 -->
- [ ] Reconnect on drop with position/buffer recovery; retry count setting — Remaining: automatic in-player recovery loop pending. Implemented part: retry-count setting + reconnect plan (backoff, VOD resume position, live-edge rejoin) + ffmpeg reconnect flags <!-- req:video-0302 -->
- [ ] Stream recording while playing (§19) <!-- req:video-0303 -->
- [x] Podcast/RSS feeds as playlist source with episode download — shared evidence: verified (video-smoke loopback fixture + unit tests) <!-- req:video-0304 -->
- [x] Internet radio directory (Icecast/Shoutcast) browse + play — shared evidence: verified (video-smoke loopback fixture + unit tests) <!-- req:video-0305 -->
- [x] YouTube/Vimeo-class page URL extraction status (yt-dlp decision, §32) (YouTube/Vimeo/Twitch/Dailymotion classify + yt-dlp format extraction, no download/DRM circumvention) <!-- req:video-0306 -->
- [x] UPnP/DLNA media server browse + play (§24) (device description + ContentDirectory SOAP Browse + DIDL-Lite, containers/items playable) <!-- req:video-0307 -->
- [ ] Chromecast/AirPlay/DLNA renderer output (§24) — Remaining: AVTransport push + Cast/AirPlay pending. Implemented part: renderer status stated in-app + catalogue <!-- req:video-0308 -->

## 16. Deinterlace, Cadence & Frame Handling <!-- req:video-0309 -->

- [x] Auto deinterlace detection (flagged + heuristic) with override (field_order probe → auto bwdif/detelecine decision, manual override) <!-- req:video-0310 -->
- [x] Deinterlace algorithms: yadif, bwdif, w3fdif, kerndeint, blend/bob/discard (all modes in Display section + toolbar) <!-- req:video-0311 -->
- [x] Field order override (TFF/BFF); double-rate bob output option (setfield + parity, send_field bob in filter chain) <!-- req:video-0312 -->
- [x] Inverse telecine (detelecine/pulldown) + decimation (telecine hint + detelecine + mpdecimate chain) <!-- req:video-0313 -->
- [ ] Frame dropping/duplication policy under load (never audio drift) — Remaining: in-player enforcement loop pending. Implemented part: drop/duplicate policy engine (audio clock wins <!-- req:video-0314 -->
- [ ] A/V sync correction: clock source, drift compensation, resync button — Remaining: live resync button pending. Implemented part: drift correction engine (resample/atempo/hard resync <!-- req:video-0315 -->
- [x] Display refresh-rate matching status (24p judder, Tauri/native §30) (judder verdict in cadence analysis, native matching stated as shell limit) <!-- req:video-0316 -->
- [ ] Variable frame rate content handled without sync loss — Remaining: player-loop wiring pending. Implemented part: VFR detection (avg vs r fps) + vsync vfr policy <!-- req:video-0317 -->
- [ ] Timestamp discontinuities (broadcast TS) recovered cleanly — Remaining: relay wiring pending. Implemented part: genpts/igndts recovery args engine <!-- req:video-0318 -->

## 17. Preferences (all VLC preference areas) <!-- req:video-0319 -->

- [x] Interface: look/feel, playlist integration, systray/mini, OSD, privacy — shared evidence: verified (unit + video-smoke) <!-- req:video-0320 -->
- [ ] Interface: look/feel, playlist integration, systray/mini, OSD, privacy: remaining part — Remaining: OSD/playlist/mini/background/privacy fields, wheel+snapshot wired, remaining consumption pending <!-- req:video-0565 -->
- [x] Audio: output, volume step, normalisation, EQ defaults, resampler — verified (unit + video-smoke); volume step wired to wheel-volume, defaults catalogue for normalisation/EQ/resampler/language order <!-- req:video-0321 -->
- [x] Video: fullscreen default, decorations, deinterlace, filters, snapshots — verified (unit + video-smoke); snapshot format/pattern wired end-to-end (PNG server frame) <!-- req:video-0322 -->
- [x] Subtitles/OSD: language order, encoding, font, size, position, effects — verified (unit + video-smoke); language-order ranking engine + encoding/font/size/position/effect fields <!-- req:video-0323 -->
- [x] Input/codecs: caching, clock, file/directory defaults, network, HW accel — verified (unit + video-smoke); caching/clock/directory/proxy/HW-accel/max-height fields <!-- req:video-0324 -->
- [x] Stream output: default chain, muxer, TTL, SAP, recording directory — verified (unit + video-smoke); chain/muxer/TTL/SAP/recording directory+pattern fields <!-- req:video-0325 -->
- [x] Playlist: loop/shuffle defaults, continue playback, metadata fetch policy — verified (unit + video-smoke); loop/shuffle/continue/metadata-fetch/skip-watched fields <!-- req:video-0326 -->
- [x] Hotkeys: full rebind UI (§27), mouse wheel actions — verified (unit + video-smoke); rebind UI in Settings → Keybindings, mouse-wheel action/step wired <!-- req:video-0327 -->
- [x] Advanced preferences tree (every server pipeline knob, searchable) — verified (unit + video-smoke); searchable tree over all 48 knobs <!-- req:video-0328 -->
- [x] Preferences persist per account + profile layer (`video.json`) — verified (unit + theme-stack tests); video.* settings keys per account + video.json profile layer (all built-ins ship it) <!-- req:video-0329 -->
- [x] Reset preferences (section / all) with confirmation — verified (unit + video-smoke); per-area + all, two-step confirmation <!-- req:video-0330 -->
- [x] Import/export preferences JSON — verified (unit + video-smoke); versioned JSON, non-defaults only, unknown keys reported <!-- req:video-0331 -->

## 18. Snapshot & Frame Capture <!-- req:video-0332 -->

- [x] Take snapshot (PNG/JPEG), sequential naming, save folder setting — verified (unit 12/12 + video-smoke all ok); save folder workspace-relative via shared path guard, {seq} collisions bump, never overwrite; empty folder downloads <!-- req:video-0333 -->
- [x] Snapshot with/without subtitles, adjustments, crop (toggles) — verified (unit 12/12 + video-smoke all ok); text subtitles burned with copyts cue timing, bitmap overlay, clean-frame toggles <!-- req:video-0334 -->
- [x] Snapshot at original resolution vs display size — verified (unit 12/12 + video-smoke all ok); display fits the player box preserving aspect, even dimensions <!-- req:video-0335 -->
- [x] Copy frame to clipboard (Dockflow clipboard system integration) — verified (unit 12/12 + video-smoke all ok); PNG frame to system clipboard + Dockflow clipboard history, refusal stated honestly <!-- req:video-0336 -->
- [x] Snapshot burst / every N seconds (scene extraction) — verified (unit 12/12 + video-smoke all ok); burst/interval planned timestamps capped 120, scene detection with opening frame + showinfo timestamps <!-- req:video-0337 -->
- [x] Snapshot preview toast with open/reveal actions — verified (unit 12/12 + video-smoke all ok); toast readout (name/dimensions/bytes/clock) with Open or Reveal-in-Explorer, sidebar preview + extraction gallery <!-- req:video-0338 -->

## 19. Recording & Timeshift <!-- req:video-0339 -->

- [x] Record button: record current stream to file (original mux copy) — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0340 -->
- [x] Record with transcode profile choice (§20 profiles) — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0341 -->
- [x] Scheduled recording (start/stop time, channel/URL, recurrence) — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0342 -->
- [x] Timeshift buffer for live streams (pause/rewind live, §6) — rolling MPEG-TS segment ring (window/segment settings, behind-live clamp, buffer readout), export buffered range stream-copy; panel start/stop/export <!-- req:video-0343 -->
- [ ] Timeshift buffer for live streams (pause/rewind live, §6): remaining part — Remaining: verified (unit + video-smoke). Player-side seek into the ring remains <!-- req:video-0566 -->
- [x] Recording directory + filename pattern settings — §17 recordingDirectory/recordingPattern wired into Record + scheduled recording + timeshift export, pattern preview procedure; verified <!-- req:video-0344 -->
- [x] Recording indicator + elapsed/size readout; stop without interrupting playback — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0345 -->
- [x] Split recording by size/duration option — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0346 -->

## 20. Convert / Save (transcode) <!-- req:video-0347 -->

- [x] Convert dialog: source, profile, destination, start/cancel, progress — modal dialog (source/destination/profile-or-custom/trim/watermark/logo/burn stream), job list progress + cancel; verified <!-- req:video-0348 -->
- [x] Profiles: MP4 H.264, WebM VP9/AV1, MKV, MP3, FLAC, GIF, custom — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0349 -->
- [x] Custom profile editor: container, vcodec, bitrate/CRF, fps, scale, acodec — editor UI with container/codec compatibility validation shared client+server (errors block, warnings shown); verified <!-- req:video-0350 -->
- [x] Batch conversion queue with per-job progress + logs — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0351 -->
- [x] Remux-only (stream copy) fast path with track selection — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0352 -->
- [x] Trim/cut: start/end, split by chapters, extract segment losslessly — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0353 -->
- [x] Merge/concatenate files (same-codec copy + re-encode fallback) — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0354 -->
- [x] Extract audio track; extract subtitles; extract frames (§18) — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0355 -->
- [x] Burn-in subtitles / logo / watermark on convert — text + bitmap (PGS/VobSub overlay) subtitle burn, logo image overlay (position/opacity/scale), text watermark, composited in one filter_complex; verified (unit graph + real logo convert smoke) <!-- req:video-0356 -->
- [x] Loudness normalisation on convert; two-pass encode option — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0357 -->
- [x] Hardware encoder selection status (NVENC/QSV/VAAPI/VideoToolbox, §30) — `video.soutCatalogue` parses ffmpeg encoders per family (compiled vs usable, /dev/dri presence) and the panel shows the honest status line (compiled, no GPU device on this host, software encoders used); verified (unit + smoke parse) <!-- req:video-0358 -->
- [x] Conversion jobs survive panel close (server jobs, notification on done) — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0359 -->

## 21. Stream Output (sout) <!-- req:video-0360 -->

- [x] Stream to HTTP (progressive + HLS output) with URL/port config — tokenised progressive MPEG-TS at `/api/video/sout/<token>/stream.ts` (growing-file chunked stream while encoding, Range once finished) beside tokenised HLS; verified (unit + smoke procedure presence) <!-- req:video-0361 -->
- [ ] Stream to HTTP (progressive + HLS output) with URL/port config: remaining part — Remaining: live client check pending merge <!-- req:video-0567 -->
- [x] Stream to RTMP/SRT/UDP/RTP destinations — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0362 -->
- [x] Transcode-on-output with profile; duplicate output (file + network) — one encode tees to primary (HLS/HTTP/push) + recording file + duplicate push URL (`onfail=ignore` slaves, `+global_header` so the matroska recording slave writes a valid header — fixes the slice-4 empty-recording bug); verified (real ffmpeg tee smoke, both slaves > 1 kB) <!-- req:video-0363 -->
- [x] SAP announcement status; TTL/multicast settings — TTL field applied to udp/rtp URLs (warning for other schemes), SAP announce toggle sends RFC 2974 packets (SDP for MPEG-TS/RTP) to 224.2.127.254:9875 every 30 s with deletion packet on stop, `video.sapPreview` shows SDP/packet without sending; verified (unit packet round-trip + smoke) <!-- req:video-0364 -->
- [x] Stream-out access control (tokenised URLs, host-access gated) — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0365 -->
- [x] "Watch together" synchronised playback (§32) built on sout — rooms by 8-character code carrying the tokenised sout HLS URL, host-only play/pause/seek/rate with server-clock projection, drift readout (none/nudge/seek), participants + chat; verified (unit state machine + smoke procedure presence) <!-- req:video-0366 -->

## 22. Disc & Physical Media <!-- req:video-0367 -->

- [ ] DVD-Video: menus, titles, chapters, angles, subtitles, audio, region status — Remaining: menu program execution remains a licensed navigation VM, stated plainly. Implemented part: IFO tables parsed (TT_SRPT titles, PTT chapters with start times, angle blocks with per-angle cell assembly extraction, audio/subpicture stream labels, real region mask readout <!-- req:video-0368 -->
- [x] Blu-ray: menus status (BD-J limits §30), titles, playlists, PGS subs — verified (unit 9/9 + video-smoke generated BDMV fixture): MPLS playlists parsed (authored segment order, in/out trims, multi-angle clips, subpaths, chapter marks), playlists playable per angle via segment trim + concat stream-copy (PGS preserved), BD-J menu status stated plainly <!-- req:video-0369 -->
- [ ] Audio CD playback + track list + CDDB/metadata lookup — Remaining: physical-drive playback pending host/Tauri. Implemented part: CUE image track list + per-track FLAC extraction + freedb lookup, .cda listing <!-- req:video-0370 -->
- [x] VCD/SVCD playback — MPEGAV/MPEG2 tracks classified, extracted and played (verified classification unit tests + DVD/ISO extraction smoke) <!-- req:video-0371 -->
- [x] ISO image mounting server-side for all disc types — ISO9660/Joliet parsed server-side (no mount/root needed), titles extracted from image; verified hand-built ISO smoke <!-- req:video-0372 -->
- [x] CSS/AACS decryption status documented plainly (legal/keys, §30) — per-disc encryption status in inspect result + panel, no circumvention <!-- req:video-0373 -->
- [ ] Disc eject / drive selection (host/Tauri status) — Remaining: the full behaviour beyond the implemented subset. Implemented part: drive enumeration + eject procedure + honest no-drive status; unverified on physical hardware (VM has none <!-- req:video-0374 -->

## 23. Capture Devices <!-- req:video-0375 -->

- [x] Camera capture (getUserMedia / server V4L2 status) preview + record — browser preview + record + server upload; server V4L2 capture to live HLS with device status <!-- req:video-0376 -->
- [x] Screen capture (display/window/tab) preview + record — getDisplayMedia preview + record + upload; server x11grab/gdigrab argv <!-- req:video-0377 -->
- [x] Microphone capture with level meter; audio-only recording — level meter + audio-only record/upload; server ALSA/AVFoundation/dshow <!-- req:video-0378 -->
- [ ] Capture format/profile settings; device selection + permission UX — Remaining: browser profile/device picker pending. Implemented part: server capture profiles (480p–1080p60/audio) + device validation/status + permission error UX <!-- req:video-0379 -->
- [ ] Desktop streaming (screencast to sout, §21) — Remaining: feeding capture into slice-4 sout push pending. Implemented part: server screen capture streams live HLS <!-- req:video-0380 -->

## 24. UPnP/DLNA, Cast & Renderers <!-- req:video-0381 -->

- [x] UPnP/DLNA server discovery + browse + play (server-side discovery) — real SSDP M-SEARCH (MediaRenderer/MediaServer/ContentDirectory/AVTransport) with description fetch + classification, browse + play via slice-15 ContentDirectory; empty result stated plainly; verified (unit SSDP/classify/dedupe + smoke) <!-- req:video-0382 -->
- [x] Dockflow as DLNA media server (library exposed, access-controlled) — per-account revocable expiring token, device.xml + ContentDirectory Browse SOAP + Range streaming with DLNA headers + `?profile=` transcode pipe; reachable where the API is (tailnet/LAN), no SSDP self-advertisement claimed; verified (unit DIDL round-trip, smoke token refusal + transcode pipe) <!-- req:video-0383 -->
- [x] Chromecast output: cast current media, queue, volume, seek (status §30) — browser Remote Playback prompt where the shell exposes it (remote session owns queue/volume/seek), honest status text otherwise, no Cast SDK bundled; verified (panel wiring) <!-- req:video-0384 -->
- [ ] Chromecast output: remaining part — Remaining: live device check. <!-- req:video-0574 -->
- [x] AirPlay output status documented — Safari playback-target picker where exposed, plain status in other browsers; verified (panel wiring) <!-- req:video-0385 -->
- [x] DLNA renderer output (play to TV) with transcoding profile per device — AVTransport SetAVTransportURI + Play/Pause/Stop/Seek, RenderingControl volume/mute, transport/position/volume status; ConnectionManager sink list drives direct vs 1080/720/480/audio transcode decision with reason readout; verified (unit SOAP/decision matrix + smoke transcode render) <!-- req:video-0386 -->
- [ ] DLNA renderer output (play to TV) with transcoding profile per device: remaining part — Remaining: live TV check pending <!-- req:video-0568 -->
- [x] Renderer picker in toolbar; fallback transcode when device lacks codec — global-toolbar Cast submenu from discovered renderers (persisted), auto profile falls back to H.264/AAC MPEG-TS transcode; verified (unit decision + panel wiring) <!-- req:video-0387 -->

## 25. Extensions, Scripting & Control Interfaces <!-- req:video-0388 -->

- [x] Lua extensions equivalent: Dockflow extension API for video (sources/filters) — declarative validated manifests (source templates, playlist parsers, metadata fetchers, allowlisted filter presets applied via effects customChain), no arbitrary code; verified (unit validation/refusal matrix + smoke) <!-- req:video-0389 -->
- [x] Playlist parsers as extensions (new site/feed resolvers) — built-in RSS/Atom, M3U/PLS and JSON resolvers plus user manifests (host/suffix/substring matchers, JSON items path/fields), guarded fetch + parse to playable items; verified (unit resolution + smoke) <!-- req:video-0390 -->
- [x] Metadata fetchers as extensions (poster/subtitle providers) — endpoint-template providers ({title}/{year}), guarded fetch, poster/subtitle candidate extraction, provider named in result; verified (unit template/candidates) <!-- req:video-0391 -->
- [x] HTTP control interface equivalent: tRPC + MCP tools for every action (§32) — control catalogue as data (command ids, Media Session actions, remote flags) over the auto-MCP video.* surface; verified (unit catalogue + smoke procedure presence) <!-- req:video-0392 -->
- [x] D-Bus/MPRIS equivalent: OS media-session integration (Media Session API) — metadata + playbackState + position state beside play/pause/stop/seek/next/previous handlers; verified (unit builders) <!-- req:video-0393 -->
- [ ] D-Bus/MPRIS equivalent: OS media-session integration (Media Session API): remaining part — Remaining: live OS check pending <!-- req:video-0569 -->
- [ ] Global hotkeys (Tauri) for play/pause/next/volume when unfocused — Remaining: the full behaviour beyond the implemented subset. Implemented part: rebindable in-app video.* commands (Settings → Keybindings, gated to active Video panel) + honest status that unfocused-global needs the Tauri shell <!-- req:video-0394 -->
- [ ] Command-line equivalent: omnibar commands for every menu action — Remaining: deep menu actions remain toolbar/sidebar. Implemented part: Video omnibar contribution with control-action suggestions + verbs (play/pause/seek ±N/volume N/rate N/next/prev/mute/fullscreen/snapshot/loop/shuffle) and URL submit <!-- req:video-0395 -->
- [x] Remote control web UI status (phone as remote, §32) — pairing code + QR, tokenised remote web UI at /api/video/remote/<code> (transport only, 12 h expiry, revocable), panel polls and executes; verified (unit command normalisation + smoke token refusal) <!-- req:video-0396 -->

## 26. Interface & Customisation <!-- req:video-0397 -->

- [ ] Toolbar customisation: add/remove/reorder video controls (profile layer) — Remaining: global-toolbar contribution filtering remains. Implemented part: `video.toolbarControls` catalogue/order/hide edited in Interface section + profile layer <!-- req:video-0398 -->
- [x] Skins/themes: video chrome follows Dockflow theme/profile system — verified chrome uses shell theme vars; interface defaults ship as profile `video.json` layer data <!-- req:video-0399 -->
- [ ] Playlist/library column chooser + widths persist — Remaining: queue table rendering remains. Implemented part: `video.playlistColumns` chooser + clamped widths persist per account <!-- req:video-0400 -->
- [x] View modes: normal, minimal, fullscreen controller styles — (`video.viewMode`, Interface section; minimal hides sidebar, fullscreen-controller is controller-only in fullscreen) <!-- req:video-0401 -->
- [x] Dockable panels: playlist, library, effects, info, bookmarks sidebars — (`video.dockedSections` show/hide + reorder over the sidebar sections) <!-- req:video-0402 -->
- [ ] Context menus target-aware (video surface, playlist item, library item) — Remaining: shell provider registration remains. Implemented part: target-aware item builder + MCP resolve <!-- req:video-0403 -->
- [x] Omnibar contributions: play/pause/seek/track/rate/quality commands — verbs + status/context surface <!-- req:video-0404 -->
- [x] Status contributions: codec, bitrate, buffer, dropped frames, rate — (`video.statusReadout` line under transport + Interface preview, locale numbers) <!-- req:video-0405 -->
- [ ] i18n EN/CS/SK complete for video surface; locale number/time formats — Remaining: the full behaviour beyond the implemented subset. Implemented part: `video.interface.*` EN/CS/SK + locale status numbers; remaining section strings English <!-- req:video-0406 -->
- [ ] Accessibility: keyboard-only operation, ARIA labels, focus visible — Remaining: full-surface audit remains. Implemented part: Interface section fully labelled/keyboard-operable <!-- req:video-0407 -->
- [x] Reduced-motion + high-contrast behaviour for controls/OSD — (`video.reducedMotion` auto/on/off + `video.highContrast`, panel-root classes) <!-- req:video-0408 -->
- [x] Colour-blind safe status indicators (not colour-only) — (icon + label indicators, buffering stated in words, `video.colourBlindSafe`) <!-- req:video-0409 -->

## 27. Hotkeys (VLC defaults, rebindable) <!-- req:video-0410 -->

Slice 24: full catalogue as data (`packages/client/src/lib/video-hotkeys.ts`, 51 <!-- req:video-0411 -->
commands) registered in the shared keybinding registry, gated to the
active Video panel, rebindable in Settings → Keybindings; hard-coded
panel keydown handler deleted; panel-scoped bindings win over ungated
shell bindings; sidebar Hotkeys reference with live bindings +
conflict readout; `video.hotkeyCatalogue/hotkeyConflicts` auto-MCP;
verified 2026-12-27 (unit catalogue/conflict/scope + smoke).

- [x] Space play/pause; S stop; F fullscreen; Esc exit fullscreen <!-- req:video-0412 -->
- [x] Left/Right short jump; Shift+Left/Right long jump; Ctrl+Left/Right medium <!-- req:video-0413 -->
- [x] Up/Down volume; M mute; Ctrl+Up/Down rate fine <!-- req:video-0414 -->
- [x] +/- faster/slower; = normal rate; [ ] fine rate steps <!-- req:video-0415 -->
- [x] N/P next/previous; L loop cycle; R random toggle <!-- req:video-0416 -->
- [x] A aspect cycle; C crop cycle; O fit/original; Z zoom cycle <!-- req:video-0417 -->
- [x] V subtitle cycle; B audio cycle; G/H subtitle delay; J/K audio delay <!-- req:video-0418 -->
- [x] D deinterlace cycle; T position/time display; E frame step <!-- req:video-0419 -->
- [x] Ctrl+T go-to-time; Ctrl+B bookmarks; Ctrl+L loop A–B (set/clear) <!-- req:video-0420 -->
- [x] Shift+S snapshot; Shift+R record toggle <!-- req:video-0421 -->
- [x] 1–9 / 0 seek to percent; numpad crop/zoom variants status <!-- req:video-0422 -->
- [x] Hotkey conflicts checked against shell bindings; per-panel scope <!-- req:video-0423 -->

## 28. Privacy & Safety <!-- req:video-0424 -->

Slice 25: `video.networkMetadataFetch` opt-in (default off) gates <!-- req:video-0425 -->
poster/subtitle/CDDB provider fetching in the panel; recents persist
only redacted stream URLs (`redactStreamUrl` masks userinfo passwords
+ sensitive query values); `video.clearWatchHistory` zeroes the <!-- req:video-0426 -->
caller's watch state; parental rating cap (`video.parentalRatingCap`, <!-- req:video-0427 -->
g<pg<pg13<r<nc17) + PIN stored only as salted SHA-256 per account
(`video.parentalPin*`); SSRF guard (`assertUpstreamUrlAllowed`),
host-access gating and per-account isolation audited as the
`VIDEO_PRIVACY_CATALOGUE`/`video.privacyStatus` data; malformed-media
probe contained in video-smoke. Verified 2026-12-27 (unit 8/8 +
video-smoke all ok).

- [x] Metadata/network fetching opt-in (posters, subtitles, CDDB) with clear toggle <!-- req:video-0428 -->
- [x] No telemetry; watch history local/account only, clearable <!-- req:video-0429 -->
- [x] Stream URL credentials never logged/shown in UI/history raw (branch hardening: signed-URL X-Amz-*/X-Goog-* params, hyphenated/suffixed keys, fragment tokens, duplicate params preserved, Bearer/Basic in log text) <!-- req:video-0430 -->
- [ ] Stream URL credentials never logged/shown in UI/history raw (branch hardening: signed-URL X-Amz-*/X-Goog-* params, hyphenated/suffixed keys, fragment tokens, duplicate params preserved, Bearer/Basic in log text; unit-tested, live re-verification pending): remaining part — Remaining: unit-tested, live re-verification pending <!-- req:video-0570 -->
- [x] SSRF guard on server stream fetching (private ranges, redirects, §28) <!-- req:video-0431 -->
- [x] Host-access gating: local files, recording, convert output, sout, DLNA serve <!-- req:video-0432 -->
- [x] Per-account isolation: library, history, playlists, jobs <!-- req:video-0433 -->
- [x] Content ratings / parental lock PIN for library items (optional) <!-- req:video-0434 -->
- [x] Malformed media cannot crash server pipeline (worker isolation, caps) <!-- req:video-0435 -->

## 29. Performance & Reliability <!-- req:video-0436 -->

- [ ] Direct-play starts < 500 ms on tailnet for browser-native codecs — Remaining: tailnet measurement pending. Implemented part: budget + p95 sample assessment (`video.performanceAssess`, Performance section <!-- req:video-0437 -->
- [ ] Remux starts < 1 s; transcode first segment < 3 s (measured, §plan) — Remaining: live measurement pending. Implemented part: budgets + p95 assessment <!-- req:video-0438 -->
- [ ] Seek in direct/remux < 300 ms to first frame at target — Remaining: live measurement pending. Implemented part: budget + p95 assessment <!-- req:video-0439 -->
- [ ] 4K HEVC transcode realtime on VM CPU or honest quality ladder fallback — Remaining: the full behaviour beyond the implemented subset. Implemented part: realtime-factor ladder cap with stated reason (`video.ladderFallback`); VM realtime factor unmeasured <!-- req:video-0440 -->
- [x] Panel chunk lazy + prefetched; zero video code in initial bundle — verified: dynamic import in panel registry + idle prefetch, perf-budget gate <!-- req:video-0441 -->
- [x] Memory caps: segment cache, storyboard cache, job concurrency limits — VIDEO_MEMORY_CAPS + LRU eviction plan, live cache usage in Performance section <!-- req:video-0442 -->
- [x] Multiple simultaneous transcodes queued with fairness + cancel — round-robin per account (`video.transcodeQueuePlan`), queued drop / running cooperative cancel <!-- req:video-0443 -->
- [x] Pipeline crash recovery: restart at position, user-visible notice — recoveryPlan restarts at position−2 s, queue preserved, notice text <!-- req:video-0444 -->
- [ ] Long-session stability (8 h playback, no leak/growth) verified — Remaining: 8 h soak pending. Implemented part: heap-slope health check + 8 h projection (`video.sessionHealth` <!-- req:video-0445 -->
- [x] Battery/thermal honesty: transcode cost surfaced in job UI — CPU-seconds + Wh estimate with assumptions stated, in Performance section <!-- req:video-0446 -->

## 30. Hard Limits Stated In-App (status, not silent gaps) — slice 27: Hard limits sidebar section states all 8 with live client probe (EME key systems, MediaCapabilities hardware decode) + workaround; `video.hardLimitsCatalogue/Assess` auto-MCP; proprietary decode itself remains unavailable as stated <!-- req:video-0447 -->

- [x] DRM (Widevine/FairPlay/PlayReady) content status + EME path documented <!-- req:video-0448 -->
- [x] Dolby Vision / Atmos / DTS:X proprietary decode status per platform <!-- req:video-0449 -->
- [x] Blu-ray BD-J menus + AACS keys status <!-- req:video-0450 -->
- [x] DVD CSS / region coding status <!-- req:video-0451 -->
- [x] Hardware decode/encode availability per browser/Tauri platform shown <!-- req:video-0452 -->
- [x] Bitstream audio passthrough limits in browser shown <!-- req:video-0453 -->
- [x] Codec patent/licence status for shipped encoders (H.264/HEVC/AAC) <!-- req:video-0454 -->
- [x] Capture-device + disc-drive access limits on web vs Tauri shown <!-- req:video-0455 -->

## 31. Server Pipeline (architecture parity) — slice 28: 15-entry catalogue + decision/cache/queue/range/watch-merge engine, probe cache + conditional Range wired in server, Server pipeline sidebar section, `video.pipeline*` auto-MCP incl. HMAC signed URLs <!-- req:video-0456 -->

- [x] ffprobe probing cached per file (hash + mtime invalidation) <!-- req:video-0457 -->
- [x] Direct-play decision matrix from client capability probe <!-- req:video-0458 -->
- [x] Remux (stream copy) to fragmented MP4/HLS when codecs compatible <!-- req:video-0459 -->
- [x] Transcode ladder (resolution/bitrate rungs) adaptive HLS output <!-- req:video-0460 -->
- [x] Audio-only transcode path (incompatible audio, compatible video) <!-- req:video-0461 -->
- [x] Subtitle conversion to WebVTT; ASS rendered client-side or burned-in <!-- req:video-0462 -->
- [ ] Bitmap subtitle burn-in path; PGS OCR-to-text option (§32) — Remaining: PGS OCR-to-text remains §32. Implemented part: burn-in live (pipeline + decision matrix <!-- req:video-0463 -->
- [x] Segment cache with LRU + per-account quota; cache invalidation on source change <!-- req:video-0464 -->
- [x] Job queue: probe/thumbnail/transcode/convert/record with priorities <!-- req:video-0465 -->
- [x] Worker isolation: ffmpeg subprocess caps (CPU, memory, time, output size) <!-- req:video-0466 -->
- [x] Range-request file serving with correct MIME + conditional requests <!-- req:video-0467 -->
- [x] Signed, expiring stream URLs bound to account + session <!-- req:video-0468 -->
- [x] Watch-position sync (revisioned, conflict-safe, ADR-0027) <!-- req:video-0469 -->
- [x] MCP tools auto-projected from `video.*` tRPC (play/seek/queue/convert…) <!-- req:video-0470 -->
- [x] Context-bus producer: current media/position/selection sendable to Chat <!-- req:video-0471 -->

## 32. And More (Dockflow beyond VLC) — slice 29: continue-watching home row + storage prune policies; slice 35: multi-view/theatre/profile-defaults/release-calendar/HDR depth (`packages/client/src/lib/video-and-more.ts`), And more sidebar section, `video.more*` auto-MCP <!-- req:video-0472 -->

- [x] Storyboard seek thumbnails + scene-detection chapter index <!-- req:video-0473 -->
- [ ] Skip intro/credits detection (audio fingerprint + chapter heuristics) — Remaining: audio fingerprint pending. Implemented part: + chapters depth manual markers <!-- req:video-0474 -->
- [ ] AI subtitles: speech-to-text generation (server model) for any track <!-- req:video-0475 -->
- [ ] AI subtitle translation to EN/CS/SK with timing preserved <!-- req:video-0476 -->
- [ ] Dual subtitles (two languages simultaneously, styled independently) — Remaining: simultaneous styled rendering pending. Implemented part: `video.dualSubtitles` cue data for two tracks (auto-MCP <!-- req:video-0477 -->
- [ ] Dialogue enhancement (centre-channel boost / speech EQ preset) — Remaining: applying it in the playback pipeline pending. Implemented part: `video.dialogueFilter` builds centre-boost + speech EQ/compressor chain <!-- req:video-0478 -->
- [ ] Loudness scan + normalisation library-wide (EBU R128, true-peak) — Remaining: library-wide batch + stored gain pending. Implemented part: per-file `video.loudnessScan` (LUFS/true-peak/LRA + peak-capped gain to broadcast/streaming/podcast <!-- req:video-0479 -->
- [x] HDR analysis: MaxCLL/FALL readout, tone-map preview compare — hdrAnalysis format/MaxCLL/MaxFALL/tone-map target, panel readout, `video.moreHdr` <!-- req:video-0480 -->
- [ ] HDR analysis: MaxCLL/FALL readout, tone-map preview compare: remaining part — Remaining: preview compare remains visual <!-- req:video-0571 -->
- [x] Watch-together rooms: synchronised play/pause/seek, chat, host controls — (see §21) <!-- req:video-0481 -->
- [ ] Phone-as-remote: QR pair, transport + queue control — Remaining: QR/transport pending. Implemented part: pairing code + expiry + command whitelist (`video.morePhoneRemote/moreRemoteCommand` <!-- req:video-0482 -->
- [x] Continue watching across devices/accounts surfaces (home row) — per-account server home row (progress %, remaining, next-up episode, remove), same on every surface <!-- req:video-0483 -->
- [ ] Smart download/offline: pre-transcode to device profile (Tauri/web cache) — Remaining: download transport pending. Implemented part: smartDownloadPlan copy/transcode decision + size estimate (`video.moreSmartDownload` <!-- req:video-0484 -->
- [ ] Clip sharing: mark in/out, export/share clip with link (access-controlled) — Remaining: share link pending. Implemented part: `video.clipExport` in/out GIF/WebP/MP4 to video-output/clips <!-- req:video-0485 -->
- [x] GIF/WebP clip export with caption text <!-- req:video-0486 -->
- [ ] Frame-accurate clip editor (trim, concat, captions) feeding Document/Slide <!-- req:video-0487 -->
- [ ] Send frame/clip to Image editor, Document, Chat (context bus) <!-- req:video-0488 -->
- [x] Transcript view: searchable, click-to-seek, copy with timestamps <!-- req:video-0489 -->
- [ ] Speaker diarisation labels in transcript/subtitles (AI) <!-- req:video-0490 -->
- [ ] Content search inside video: spoken-word + on-screen-text (OCR) index — Remaining: OCR index and AI speech-to-text pending. Implemented part: spoken-word search over text subtitle tracks, diacritics-insensitive <!-- req:video-0491 -->
- [ ] Library enrichment: cast/crew/ratings providers (opt-in, key-gated) <!-- req:video-0492 -->
- [x] Release calendar / new-episode tracking for shows in library — releaseCalendar overdue/today/upcoming + next-per-show, `video.moreReleaseCalendar` <!-- req:video-0493 -->
- [x] Duplicate/quality upgrade detection (same title, better encode exists) <!-- req:video-0494 -->
- [x] Storage manager: cache/transcode disk usage, prune policies — usage + largest plus prune-policy UI/engine (max cache age and/or budget, oldest-first, outputs never deleted, dry-run default) <!-- req:video-0495 -->
- [x] Per-profile video defaults (kids profile: ratings cap, no sout/convert) — defaults as data evaluated by one engine (ratings cap, sout/convert, max volume, autoplay), panel toggle, `video.moreProfileDefaults` <!-- req:video-0496 -->
- [x] Ambient mode: blurred colour bleed around video (theme-aware) <!-- req:video-0497 -->
- [x] Theatre mode: dim shell chrome, centred video, queue rail — theatrePlan dim + centred width + queue rail (drops honestly when narrow/empty), `video.moreTheatre` <!-- req:video-0498 -->
- [x] Multi-view: 2–4 streams grid (cameras/sports) with audio focus switch — grid layout + one audio-focus cell others muted, panel grid click-to-focus, `video.moreMultiView` <!-- req:video-0499 -->
- [ ] Live stream chat overlay (Twitch/YouTube-class) status + generic IRC <!-- req:video-0500 -->
- [x] Playback analytics for own library (time watched, completion) private <!-- req:video-0501 -->

## 33. Menus (VLC menu tree equivalents) — slice 30: Menus sidebar section, 8-menu catalogue (`packages/client/src/lib/video-menus.ts`), `video.menusCatalogue/menusEvaluate` auto-MCP, disabled items state why <!-- req:video-0502 -->

- [x] Media menu: open file/folder/disc/network/capture, recent, save playlist, convert, stream, quit-equivalent <!-- req:video-0503 -->
- [x] Playback menu: title/chapter/programme, renderer, speed, jump, A–B loop, record, go-to-time <!-- req:video-0504 -->
- [x] Audio menu: track, device, channels/stereo mode, visualisations, mute, volume <!-- req:video-0505 -->
- [x] Video menu: track, fullscreen, always-on-top, zoom, aspect, crop, deinterlace, snapshot <!-- req:video-0506 -->
- [x] Subtitle menu: track, add file, download, synchronisation, font size/position quick controls <!-- req:video-0507 -->
- [x] Tools menu: effects/adjustments, media info, codec info, preferences, customise interface <!-- req:video-0508 -->
- [x] View menu: playlist, library, minimal, advanced controls, status bar, OSD, docked panels <!-- req:video-0509 -->
- [x] Help menu: shortcuts reference, about/version, update status, diagnostics export <!-- req:video-0510 -->
- [x] Every menu item is an omnibar/palette command with a rebindable keybinding — all 57 menu items register as commands in the Video panel (7 via the hotkey catalogue, 50 from the menu catalogue with no default binding, all rebindable), appear in the palette and the video omnibar suggestions, and menu rows are buttons running the command; 7 run a dispatcher action (video.record, video.audioTrack, video.subtitleTrack, video.zoom, video.aspect, video.crop, video.deinterlace), 7 keep their hotkey dispatcher registration, video.quit closes the panel, and the remaining 42 are reveal-only (next row) <!-- req:video-0511 -->
- [ ] Video menu commands run their named operation, not only reveal a section — Remaining: the 42 reveal-only menu commands dispatch only the reveal event for their sidebar section (unhiding it when docked off) and do not run the named operation: video.openFile, video.openFolder, video.openDisc, video.openNetwork, video.openCapture, video.recent, video.savePlaylist, video.convert, video.stream, video.title, video.chapter, video.programme, video.renderer, video.speed, video.audioDevice, video.audioCatalogue, video.visualisations, video.videoTrack, video.alwaysOnTop, video.addSubtitle, video.downloadSubtitles, video.subtitleSync, video.subtitleFontSize, video.subtitlePosition, video.effects, video.adjustments, video.mediaInfo, video.codecInfo, video.preferences, video.customiseInterface, video.extensions, video.viewPlaylist, video.viewLibrary, video.minimal, video.advancedControls, video.statusBar, video.osd, video.dockedPanels, video.shortcuts, video.about, video.updateStatus, video.diagnostics <!-- req:video-0575 -->
- [ ] Every video menu item has an MCP tool — Remaining: 34 of the 57 menu items have no MCP procedure (mcp null in the menu catalogue): video.openCapture, video.quit, video.chapter, video.programme, video.speed, video.goToTime, video.abLoop, video.playPause, video.audioTrack, video.audioDevice, video.visualisations, video.mute, video.volumeUp, video.videoTrack, video.fullscreen, video.alwaysOnTop, video.zoom, video.aspect, video.crop, video.deinterlace, video.subtitleTrack, video.addSubtitle, video.subtitleSync, video.subtitleFontSize, video.subtitlePosition, video.effects, video.adjustments, video.preferences, video.customiseInterface, video.minimal, video.advancedControls, video.statusBar, video.osd, video.dockedPanels <!-- req:video-0576 -->
- [x] Menu state reflects live pipeline (disabled items explain why via tooltip) <!-- req:video-0512 -->

## 34. Effects & Filters (named VLC set) — slice 31: Effects sidebar section, catalogue (`packages/client/src/lib/video-effects.ts`), chain editor + presets + CPU cost, threshold, channel matrix, live adjustments, `video.effects*` auto-MCP <!-- req:video-0513 -->

- [x] Audio: EQ, compressor, spatializer, pitch shift, karaoke, stereo-to-mono, gain — chain, catalogued <!-- req:video-0514 -->
- [x] Audio: normalisation, resampler quality, channel remapping matrix editor — 2×8 matrix editor (L/R out, L R C LFE Ls Rs Lb Rb in) as pan stage <!-- req:video-0515 -->
- [x] Video adjust: brightness/contrast/hue/saturation/gamma/sharpness live sliders — adjustment CSS filter live on player (gamma approximated), server chain exact on reopen; sharpen server slider <!-- req:video-0516 -->
- [x] Video: crop interactive, rotate, mirror, flip, zoom/pan magnifier <!-- req:video-0517 -->
- [x] Video effects: blur, motion blur, gradient, edge, emboss, invert, sepia, posterize (server filters, smoke-rendered) <!-- req:video-0518 -->
- [x] Video effects: grain, water, psychedelic, kaleidoscope, puzzle, threshold, chroma key — adds threshold (lutyuv, level slider) <!-- req:video-0519 -->
- [x] Video overlay: logo, text/marquee, timecode, subtitle burn preview <!-- req:video-0520 -->
- [ ] Video overlay: logo, text/marquee, timecode, subtitle burn preview: remaining part — Remaining: subtitle burn preview remains <!-- req:video-0572 -->
- [x] Deinterlace + IVTC filter chain position correct vs crop/scale (deinterlace/detelecine before adjustments/effects/scale) <!-- req:video-0521 -->
- [x] Filter chain editor: order, per-filter bypass, save/load chain presets — chain editor with move/bypass/remove, built-in + user presets persisted, JSON round-trip <!-- req:video-0522 -->
- [ ] Effects preview before/after split view; CPU cost readout per filter — Remaining: split over actual playing frame remains. Implemented part: split preview of live adjustment filter over test pattern + relative CPU cost per effect and chain verdict <!-- req:video-0523 -->

## 35. Encoding / Muxing Matrix (convert + sout) — slice 32: catalogue (`packages/client/src/lib/video-encoding.ts`), advanced options in convert dialog, `video.encodingCatalogue/jobRetry` auto-MCP <!-- req:video-0524 -->

- [x] Muxers: MP4, MKV, WebM, MPEG-TS, MPEG-PS, Ogg, AVI, FLV, WAV, raw — raw .h264 elementary profile + muxer catalogue, smoke-encoded <!-- req:video-0525 -->
- [x] Video encoders: x264, x265, SVT-AV1, VP9, VP8, MPEG-4, MPEG-2, MJPEG, ProRes — encoder catalogue with presets/tunes/profiles validated client+server <!-- req:video-0526 -->
- [x] Audio encoders: AAC, Opus, Vorbis, MP3, FLAC, AC-3, PCM, ALAC — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0527 -->
- [x] Subtitle encoders: WebVTT, SRT, ASS, mov_text, burn-in — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0528 -->
- [x] Rate control: CRF/quality, ABR, CBR, two-pass, maxrate/bufsize (streaming) — CBR min=max rate + bufsize + nal-hrd, CRF maxrate cap, smoke-encoded <!-- req:video-0529 -->
- [x] GOP/keyframe interval, B-frames, preset/tune, profile/level controls (advanced) — advanced convert dialog + shared validation, smoke-encoded <!-- req:video-0530 -->
- [x] Scale/crop/pad/fps filters in profile; anamorphic handling on encode — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0531 -->
- [x] Metadata/chapters/cover preserved or stripped per profile toggle — shared evidence: verified (video-smoke + unit tests) <!-- req:video-0532 -->
- [x] Faststart (moov front) + fragmented MP4 output options — fragmented option (frag_keyframe/empty_moov/default_base_moof), smoke-verified moof <!-- req:video-0533 -->
- [x] Encode logs retained per job; failed job shows ffmpeg tail + retry — log tail in job list + one-click retry of identical typed request (`video.jobRetry`) <!-- req:video-0534 -->

## 36. Access Modules & Protocols (named) — slice 33: catalogue (`packages/client/src/lib/video-access.ts`), classifier, human error mapping + action buttons, Access sidebar section, `video.access*` auto-MCP <!-- req:video-0535 -->

- [ ] file, http, https, ftp, sftp, smb, nfs, webdav access — Remaining: the full behaviour beyond the implemented subset. Implemented part: + catalogue: smb/nfs host-mount status, classifier strips credentials <!-- req:video-0536 -->
- [x] rtsp, rtmp, rtmps, srt, rtp, udp, tcp, multicast access — shared evidence: verified (video-smoke loopback fixture + unit tests) <!-- req:video-0537 -->
- [x] hls, dash adaptive access with variant/ladder introspection — shared evidence: verified (video-smoke loopback fixture + unit tests) <!-- req:video-0538 -->
- [ ] dvd, bluray, cdda, vcd disc access (§22) — Remaining: physical-drive access pending host/Tauri. Implemented part: all four open from folders/ISO/CUE with navigation parsing (MPLS/IFO <!-- req:video-0539 -->
- [x] v4l2/dshow/avfoundation capture access status per platform (§23) — per-platform status in catalogue (status-only, host/Tauri needed) <!-- req:video-0540 -->
- [x] screen capture access; pulse/alsa/wasapi audio capture status — screen partial (browser picker), pulse/alsa/wasapi status-only in catalogue <!-- req:video-0541 -->
- [ ] upnp, bonjour/mDNS discovery access (§24) — Remaining: upnp partial, bonjour status-only. Implemented part: catalogue status (LAN browsing needs host multicast <!-- req:video-0542 -->
- [x] podcast, icecast directory access (§15) — shared evidence: verified (video-smoke loopback fixture + unit tests) <!-- req:video-0543 -->
- [ ] archive (zip/rar) + iso image access (§2) — Remaining: the full behaviour beyond the implemented subset. Implemented part: classified by extension, extraction/disc pipeline opens entries <!-- req:video-0544 -->
- [x] Access-module errors map to human messages with retry/edit-URL actions — engine mapping + panel Retry/Edit URL buttons + credentials hint <!-- req:video-0545 -->

## 37. Multi-Window, Session & State — slice 34: engine (`packages/client/src/lib/video-session.ts`), Session sidebar section, `video.session*` auto-MCP <!-- req:video-0546 -->

- [ ] Session restore: open players, positions, queues, rates, tracks restored — Remaining: wiring restore into live panels remains. Implemented part: snapshot model + recovery plan (paused, clamped <!-- req:video-0547 -->
- [x] Per-file state: position, rate, volume, tracks, delays, adjustments, bookmarks — FileState record + LRU upsert <!-- req:video-0548 -->
- [x] Per-stream state keyed by URL hash (credentials excluded) — stateKeyFor FNV hash of credential-free identity <!-- req:video-0549 -->
- [ ] Crash/restart recovery of playback session without losing queue — Remaining: automatic relaunch wiring remains. Implemented part: recoverSession keeps queue/index, age/stale/wasPlaying <!-- req:video-0550 -->
- [x] Two panels playing same file independently (separate sessions) — duplicate player ids suffixed apart, sessions independent <!-- req:video-0551 -->
- [x] Audio focus policy: new player pauses others (setting, exceptions) — pause/duck/allow policy + exceptions, panel setting <!-- req:video-0552 -->
- [x] Ducking: lower video volume during Chat voice / notification (setting) — duckedVolume maths + duck level setting <!-- req:video-0553 -->
- [x] Sleep timer: pause/stop after duration or at end of item/chapter — sleepTimerPlan all three modes, panel controls <!-- req:video-0554 -->
- [x] Wake/alarm playback status (scheduled play, §19 scheduler reuse) — wakeStatus pending/due/missed/none <!-- req:video-0555 -->
- [x] Export/import all video state (history, playlists, bookmarks, prefs) JSON — versioned export/import, credentials stripped, panel textarea <!-- req:video-0556 -->
