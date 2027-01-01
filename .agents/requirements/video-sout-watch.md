# Video stream output + watch together (slice 19, §21/§20/§32) <!-- req:video-sout-watch-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:video-sout-watch-0002 -->
parity state and open clauses live in the owning checklist
[video.md](video.md) §21 Stream Output (measured 6/ at
conversion), §20 Convert / Save (measured 12/12, hardware-encoder
status), and §32 And More (measured 14/
watch-together). No new dependencies; no profile special cases;
every procedure auto-projects as an MCP tool.

## Engine <!-- req:video-sout-watch-0003 -->

Pure engine `packages/client/src/lib/video-sout.ts`: <!-- req:video-sout-watch-0004 -->

- `parseSoutDestination(url)` — scheme/host/port + multicast <!-- req:video-sout-watch-0005 -->
  classification (IPv4 224.0.0.0/4, IPv6 ff00::/8) for
  rtmp/rtmps/srt/udp/rtp; invalid shapes return a plain reason.
- `applySoutUrlOptions(url, { ttl })` — TTL (1–255, clamped) is a <!-- req:video-sout-watch-0006 -->
  udp/rtp protocol option, appended as the `ttl` query parameter
  ffmpeg's udp protocol reads; other schemes return the URL
  unchanged with a warning, never a silent drop.
- `buildSdp({ name, host, port, originIp, sessionId, version })` — <!-- req:video-sout-watch-0007 -->
  RFC 4566 session description for MPEG-TS over RTP/UDP
  (`m=video <port> RTP/AVP 33`, `a=rtpmap:33 MP2T/90000`,
  `c=IN IP4 <host>/ <ttl>` for multicast).
- `buildSapPacket({ sdp, originIp, deletion, msgIdHash })` — <!-- req:video-sout-watch-0008 -->
  RFC 2974 SAP packet: V=1, address-type IPv4, deletion bit,
  message-id hash, originating source, `application/sdp\0` payload
  type, SDP body. `parseSapHeader(bytes)` reads it back.
- `buildTeeOutput(slaves)` — ffmpeg tee muxer string for duplicate <!-- req:video-sout-watch-0009 -->
  output (file + network + HLS in one encode). Slave targets
  containing `|` or newlines are refused plainly (tee grammar);
  `onfail=ignore` per slave so one dead destination never kills the
  others.
- Watch-together state machine: `applyWatchCommand(state, command, <!-- req:video-sout-watch-0010 -->
  nowMs)` (play/pause/seek/rate/title, revision increments, position
  clamped to duration), `projectedWatchPosition(state, nowMs)`
  (playing state advances by elapsed × rate), `watchDriftAction`
  (none < 0.35 s, nudge rate within 2 s, seek beyond),
  `normalizeRoomCode`, chat message validation (trimmed, capped).
- `hardwareEncoderStatus(encodersText, devicePresent)` — parses <!-- req:video-sout-watch-0011 -->
  `ffmpeg -encoders` for NVENC/QSV/VAAPI/VideoToolbox/AMF families
  and reports compiled vs usable (device present) honestly; software
  encoders remain the default until a GPU host exists.

## Server <!-- req:video-sout-watch-0012 -->

- `soutStart` destinations: `hls`, `http` (progressive MPEG-TS at <!-- req:video-sout-watch-0013 -->
  tokenised `/api/video/sout/<token>/stream.ts`, served as a
  growing-file chunked stream while encoding, Range requests
  honoured once finished), `push`. Options: `alsoRecord`,
  `alsoPushUrl` (duplicate output through the tee muxer — primary +
  recording + push in one encode), `ttl`, `sapAnnounce` + `sapName`
  (SAP packet to 224.2.127.254:9875 every 30 s while a multicast
  udp/rtp push runs, deletion packet on stop; send failures logged
  on the job, never fatal). Token surface stays host-gated at start,
  6 h expiry.
- `video.soutCatalogue` — destination kinds, schemes, SAP defaults, <!-- req:video-sout-watch-0014 -->
  hardware-encoder status (encoders probe + `/dev/dri` presence).
- `video.sapPreview` — SDP + packet byte length for a destination <!-- req:video-sout-watch-0015 -->
  without sending anything.
- Watch rooms (`packages/server/src/video-sout.ts`, in-memory, 6 h <!-- req:video-sout-watch-0016 -->
  expiry, same posture as sout jobs): `video.watchRoomCreate`
  (host-gated; media path + optional tokenised sout HLS URL so
  guests can actually watch), `video.watchRoomJoin` /
  `video.watchRoomState` / `video.watchRoomLeave` (protected; join
  by 8-character code), `video.watchRoomCommand` (host-only
  transport), `video.watchRoomAgent` (participants only, capped
  history; the chat procedure in code). Participants heartbeat
  through state polls; stale participants (> 30 s) drop from the
  readout. Host leaving closes the room.

## Panel <!-- req:video-sout-watch-0017 -->

Convert · Record · Stream section: Stream HTTP button, also-record + <!-- req:video-sout-watch-0018 -->
duplicate-to-push + SAP-announce toggles, TTL field,
hardware-encoder status line, and a Watch together block (create
room from the open file, join by code, host transport controls,
projected position + drift readout, participants, chat). The last
sout URL is attached to a created room automatically.

## Honest limits <!-- req:video-sout-watch-0019 -->

Sout jobs and watch rooms are in-memory server state with 6 h <!-- req:video-sout-watch-0020 -->
expiry: they survive panel close, not API restart. Hardware
encoders are reported compiled vs usable; without a GPU device the
usable verdict is false and software encoding is the route.

## Preserved contract detail (former plan: video-sout-watch.md; disposition: preserved) <!-- req:video-sout-watch-0021 -->

Contract detail from the former plan that the rows above do not carry <!-- req:video-sout-watch-0022 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Video slice 19 — Stream output completion + watch together (§21, §20 HW status) <!-- req:video-sout-watch-0023 -->

Contract for parity `.agents/requirements/video.md` §21 (all boxes), the §20 <!-- req:video-sout-watch-0024 -->
hardware-encoder status box, and the §32 watch-together box. No new
dependencies; no profile special cases; every procedure auto-projects
as an MCP tool.

### Pure engine `packages/client/src/lib/video-sout.ts` <!-- req:video-sout-watch-0025 -->

  ffmpeg's udp protocol reads; other schemes return the URL unchanged <!-- req:video-sout-watch-0026 -->
  with a warning, never a silent drop.

  type, SDP body. `parseSapHeader(bytes)` reads it back (tests). <!-- req:video-sout-watch-0027 -->

- `soutStart` destinations: `hls` (existing), `http` (new: <!-- req:video-sout-watch-0028 -->
  progressive MPEG-TS at tokenised `/api/video/sout/<token>/stream.ts`,
  served as a growing-file chunked stream while encoding, Range
  requests honoured once finished), `push` (existing). Options:
  `alsoRecord` (existing), `alsoPushUrl` (duplicate output through
  the tee muxer — primary + recording + push in one encode),
  `ttl`, `sapAnnounce` + `sapName` (SAP packet to
  224.2.127.254:9875 every 30 s while a multicast udp/rtp push runs,
  deletion packet on stop; send failures logged on the job, never
  fatal). Token surface stays host-gated at start, 6 h expiry.

- Watch rooms (`packages/server/src/video-sout.ts`, in-memory, 6 h expiry, <!-- req:video-sout-watch-0029 -->
  same posture as sout jobs): `watchRoomCreate` (host-gated; media
  path + optional tokenised sout HLS URL so guests can actually
  watch), `watchRoomJoin`/`watchRoomState`/`watchRoomLeave`
  (protected; join by 8-character code), `watchRoomCommand`
  (host-only transport), `watchRoomChat` (participants, capped
  history). Participants heartbeat through state polls; stale
  participants (> 30 s) drop from the readout.

Convert · Record · Stream section gains: Stream HTTP button, <!-- req:video-sout-watch-0030 -->
also-record + duplicate-to-push + SAP-announce toggles, TTL field,

Unit tests for the pure engine; video-smoke additions (tee duplicate <!-- req:video-sout-watch-0031 -->
to file + UDP loopback with real ffmpeg, SAP packet round-trip,
procedure presence). Full tsc/headless screenshot under parallel
load remains the standing caveat.
