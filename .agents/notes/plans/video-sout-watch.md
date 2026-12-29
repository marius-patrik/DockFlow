# Video slice 19 — Stream output completion + watch together (§21, §20 HW status)

Contract for parity `.agents/notes/requirements/video.md` §21 (all boxes), the §20
hardware-encoder status box, and the §32 watch-together box. No new
dependencies; no profile special cases; every procedure auto-projects
as an MCP tool.

## Pure engine `packages/client/src/lib/video-sout.ts`

- `parseSoutDestination(url)` — scheme/host/port + multicast
  classification (IPv4 224.0.0.0/4, IPv6 ff00::/8) for
  rtmp/rtmps/srt/udp/rtp; invalid shapes return a plain reason.
- `applySoutUrlOptions(url, { ttl })` — TTL (1–255, clamped) is a
  udp/rtp protocol option, appended as the `ttl` query parameter
  ffmpeg's udp protocol reads; other schemes return the URL unchanged
  with a warning, never a silent drop.
- `buildSdp({ name, host, port, originIp, sessionId, version })` —
  RFC 4566 session description for MPEG-TS over RTP/UDP
  (`m=video <port> RTP/AVP 33`, `a=rtpmap:33 MP2T/90000`,
  `c=IN IP4 <host>/ <ttl>` for multicast).
- `buildSapPacket({ sdp, originIp, deletion, msgIdHash })` —
  RFC 2974 SAP packet: V=1, address-type IPv4, deletion bit,
  message-id hash, originating source, `application/sdp\0` payload
  type, SDP body. `parseSapHeader(bytes)` reads it back (tests).
- `buildTeeOutput(slaves)` — ffmpeg tee muxer string for duplicate
  output (file + network + HLS in one encode). Slave targets
  containing `|` or newlines are refused plainly (tee grammar);
  `onfail=ignore` per slave so one dead destination never kills the
  others.
- Watch-together state machine: `applyWatchCommand(state, command,
  nowMs)` (play/pause/seek/rate/title, revision increments, position
  clamped to duration), `projectedWatchPosition(state, nowMs)`
  (playing state advances by elapsed × rate), `watchDriftAction`
  (none < 0.35 s, nudge rate within 2 s, seek beyond),
  `normalizeRoomCode`, chat message validation (trimmed, capped).
- `hardwareEncoderStatus(encodersText, devicePresent)` — parses
  `ffmpeg -encoders` for NVENC/QSV/VAAPI/VideoToolbox/AMF families
  and reports compiled vs usable (device present) honestly; software
  encoders remain the default until a GPU host exists.

## Server

- `soutStart` destinations: `hls` (existing), `http` (new:
  progressive MPEG-TS at tokenised `/api/video/sout/<token>/stream.ts`,
  served as a growing-file chunked stream while encoding, Range
  requests honoured once finished), `push` (existing). Options:
  `alsoRecord` (existing), `alsoPushUrl` (duplicate output through
  the tee muxer — primary + recording + push in one encode),
  `ttl`, `sapAnnounce` + `sapName` (SAP packet to
  224.2.127.254:9875 every 30 s while a multicast udp/rtp push runs,
  deletion packet on stop; send failures logged on the job, never
  fatal). Token surface stays host-gated at start, 6 h expiry.
- `video.soutCatalogue` — destination kinds, schemes, SAP defaults,
  hardware-encoder status (encoders probe + `/dev/dri` presence).
- `video.sapPreview` — SDP + packet byte length for a destination
  without sending anything.
- Watch rooms (`packages/server/src/video-sout.ts`, in-memory, 6 h expiry,
  same posture as sout jobs): `watchRoomCreate` (host-gated; media
  path + optional tokenised sout HLS URL so guests can actually
  watch), `watchRoomJoin`/`watchRoomState`/`watchRoomLeave`
  (protected; join by 8-character code), `watchRoomCommand`
  (host-only transport), `watchRoomChat` (participants, capped
  history). Participants heartbeat through state polls; stale
  participants (> 30 s) drop from the readout.

## Panel

Convert · Record · Stream section gains: Stream HTTP button,
also-record + duplicate-to-push + SAP-announce toggles, TTL field,
hardware-encoder status line, and a Watch together block (create
room from the open file, join by code, host transport controls,
projected position + drift readout, participants, chat). The last
sout URL is attached to a created room automatically.

## Verification

Unit tests for the pure engine; video-smoke additions (tee duplicate
to file + UDP loopback with real ffmpeg, SAP packet round-trip,
procedure presence). Full tsc/headless screenshot under parallel
load remains the standing caveat.
