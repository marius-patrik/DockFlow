# Video UPnP/DLNA, Cast & Renderers (slice 20, §24) <!-- req:video-cast-dlna-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:video-cast-dlna-0002 -->
parity state and open clauses live in the owning checklist
[video.md](video.md) §24 UPnP/DLNA, Cast & Renderers (measured 6/6
checked at conversion). No new dependencies; no profile special
cases. All procedures auto-project as MCP tools; network/device
access is host-gated and SSRF-guarded exactly like slice 15
(`assertStreamUrlAllowed`: LAN/loopback allowed for host-access
users, metadata/link-local never). The umbrella cast limits are in
[video-player.md](video-player.md).

## Engine <!-- req:video-cast-dlna-0003 -->

Pure engine `packages/client/src/lib/video-cast.ts`: <!-- req:video-cast-dlna-0004 -->

- SSDP: `buildSsdpSearch(target, mxSec)` M-SEARCH datagram; <!-- req:video-cast-dlna-0005 -->
  `classifySsdpDevice(searchTarget, usn)` → media-server /
  media-renderer / content-directory / av-transport / other;
  `dedupeSsdpResponses` by USN then location.
- SOAP: `escapeXml`, `buildSoapEnvelope(serviceType, action, args)`, <!-- req:video-cast-dlna-0006 -->
  `parseSoapFault`, `parseSoapValue` (tag extraction, entity
  decode).
- AVTransport / RenderingControl actions as data: <!-- req:video-cast-dlna-0007 -->
  `avTransportAction(name, args)` for SetAVTransportURI (with
  DIDL-Lite metadata), Play, Pause, Stop, Seek (REL_TIME),
  GetTransportInfo, GetPositionInfo; `renderingControlAction` for
  SetVolume/GetVolume/SetMute. Parsers: `parseTransportInfo`,
  `parsePositionInfo` (H:MM:SS → seconds), `parseVolume`.
- Renderer profiles: `parseSinkProtocolInfo` (GetProtocolInfo Sink <!-- req:video-cast-dlna-0008 -->
  list → mime types + DLNA profile names), `RENDERER_PROFILES`
  (original / 1080p / 720p / 480p / audio-only transcode ladders
  with container, codecs, max height/bitrate),
  `decideRendererPlayback` (source container/codecs/height/bitrate +
  sink list → direct or the smallest sufficient transcode profile,
  with reason; unknown sink list falls back to 720p H.264/AAC
  MPEG-TS, the DLNA lowest common denominator, and says so).
- DLNA media server documents: `buildDeviceDescription(baseUrl, <!-- req:video-cast-dlna-0009 -->
  name, uuid)` (MediaServer:1 + ContentDirectory:1 +
  ConnectionManager:1), `buildContentDirectoryBrowse(items, baseUrl,
  objectId, start, count)` DIDL-Lite with `res`
  protocolInfo/size/duration/resolution,
  `buildBrowseSoapResponse(didl, returned, total)`,
  `mimeForExtension`, `dlnaClassForKind`.
- Cast status catalogue: `CAST_STATUS` — Chromecast (Remote <!-- req:video-cast-dlna-0010 -->
  Playback / Presentation API in Chromium shells; queue/volume/seek
  ride the remote session where the browser offers it, stated
  plainly), AirPlay (`webkitShowPlaybackTargetPicker` in Safari; no
  web API in other browsers), DLNA renderer (full AVTransport
  control here).

## Server <!-- req:video-cast-dlna-0011 -->

`packages/server/src/video-cast.ts`. Procedures (all host-gated <!-- req:video-cast-dlna-0012 -->
except catalogue):

- `video.castCatalogue` — profiles, cast status, SSDP targets. <!-- req:video-cast-dlna-0013 -->
- `video.upnpDiscover({ timeoutMs })` — real SSDP M-SEARCH over UDP <!-- req:video-cast-dlna-0014 -->
  multicast 239.255.255.250:1900 for MediaServer/MediaRenderer/
  ContentDirectory/AVTransport targets, collects responses for the
  bounded window, fetches each unique description (guarded, 1 MiB
  cap), returns classified devices with control URLs. No devices is
  a plain empty result with the multicast note, never an error.
- `video.rendererProtocolInfo({ descriptionUrl })` — <!-- req:video-cast-dlna-0015 -->
  ConnectionManager GetProtocolInfo → parsed sink list.
- `video.rendererPlay({ descriptionUrl, libraryItemId | mediaUrl, <!-- req:video-cast-dlna-0016 -->
  title, profile })` — resolves the renderer's AVTransport control
  URL, decides direct vs transcode from the sink list + library
  metadata, mints/reuses the account DLNA share token, builds the
  media URL the renderer fetches (direct file or `?profile=`
  transcode stream), SetAVTransportURI + Play. External `mediaUrl`
  must pass the stream guard; credentials in URLs are refused.
- `video.rendererControl({ descriptionUrl, action, seekSec, volume <!-- req:video-cast-dlna-0017 -->
  })` — play/pause/stop/seek/volume/mute/status (transport +
  position + volume read back).
- `video.dlnaShareCreate({ ttlHours })` / `video.dlnaShareRevoke` / <!-- req:video-cast-dlna-0018 -->
  `video.dlnaShareStatus` — per-account in-memory token (random
  192-bit, expiry, revocable) exposing the account library.
  Host-gated.

HTTP surface `handleDlnaRequest` (wired into `handleVideoRequest` <!-- req:video-cast-dlna-0019 -->
before session auth; the token is the credential):

- `GET /api/video/dlna/<token>/device.xml` — device description. <!-- req:video-cast-dlna-0020 -->
- `POST /api/video/dlna/<token>/content-directory` — Browse SOAP <!-- req:video-cast-dlna-0021 -->
  (root container = library, items with tokenised resource URLs).
- `GET /api/video/dlna/<token>/item/<id>` — Range file serving with <!-- req:video-cast-dlna-0022 -->
  DLNA headers (`transferMode.dlna.org`,
  `contentFeatures.dlna.org`).
- `GET /api/video/dlna/<token>/item/<id>?profile=720p` — live ffmpeg <!-- req:video-cast-dlna-0023 -->
  transcode pipe (H.264/AAC MPEG-TS at the profile ladder rung),
  killed on client disconnect.

Only the token owner's non-missing library items are exposed; paths <!-- req:video-cast-dlna-0024 -->
go through `resolveWorkspacePath` + the workspace guard.

## Panel <!-- req:video-cast-dlna-0025 -->

`VideoCastSection` sidebar section after Network: Discover <!-- req:video-cast-dlna-0026 -->
renderers/servers (SSDP), device list with kind + control
availability, browse a discovered server (existing `upnpBrowse`,
play item), cast current file to a renderer (profile picker
auto/original/1080/720/480/audio, decision readout), transport
controls + volume + status for the active renderer, DLNA share
create/revoke with copyable device.xml URL, Chromecast (Remote
Playback prompt where the browser exposes it) and AirPlay (target
picker where exposed) buttons with honest status text. Discovered
renderers persist to localStorage; the global toolbar carries a
Cast submenu (renderer picker) dispatching to the section, which
casts the current file with the auto profile (fallback transcode).

## Honest limits <!-- req:video-cast-dlna-0027 -->

The DLNA share URL is only reachable where the Dockflow API is <!-- req:video-cast-dlna-0028 -->
reachable (tailnet/LAN), stated in the panel; SSDP advertisement of
Dockflow itself is not claimed. Chromecast needs a registered app +
HTTPS origin and AirPlay has no open sender: both are
status-documented with the browser-exposed picker where one exists,
never presented as full cast control.

## Preserved contract detail (former plan: video-cast-dlna.md; disposition: preserved) <!-- req:video-cast-dlna-0029 -->

Contract detail from the former plan that the rows above do not carry <!-- req:video-cast-dlna-0030 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Video slice 20 — UPnP/DLNA, Cast & Renderers (§24) <!-- req:video-cast-dlna-0031 -->

Contract, built against `.agents/requirements/video.md` §24 (6 boxes). No new <!-- req:video-cast-dlna-0032 -->
dependencies; no profile special cases. All procedures auto-project as
MCP tools; network/device access is host-gated and SSRF-guarded exactly
like slice 15 (`assertStreamUrlAllowed`: LAN/loopback allowed for
host-access users, metadata/link-local never).

### Pure engine — `packages/client/src/lib/video-cast.ts` <!-- req:video-cast-dlna-0033 -->

  `parseSoapFault`, `parseSoapValue` (tag extraction, entity decode). <!-- req:video-cast-dlna-0034 -->

  `avTransportAction(name, args)` for SetAVTransportURI (with DIDL-Lite <!-- req:video-cast-dlna-0035 -->
  metadata), Play, Pause, Stop, Seek (REL_TIME), GetTransportInfo,
  GetPositionInfo; `renderingControlAction` for SetVolume/GetVolume/
  SetMute. Parsers: `parseTransportInfo`, `parsePositionInfo`
  (H:MM:SS → seconds), `parseVolume`.
- Renderer profiles: `parseSinkProtocolInfo` (GetProtocolInfo Sink list <!-- req:video-cast-dlna-0036 -->
  → mime types + DLNA profile names), `RENDERER_PROFILES`
  (original / 1080p / 720p / 480p / audio-only transcode ladders with
  container, codecs, max height/bitrate), `decideRendererPlayback`
  (source container/codecs/height/bitrate + sink list → direct or the
  smallest sufficient transcode profile, with reason; unknown sink
  list falls back to 720p H.264/AAC MPEG-TS, the DLNA lowest common
  denominator, and says so).
- DLNA media server documents: `buildDeviceDescription(baseUrl, name, <!-- req:video-cast-dlna-0037 -->
  uuid)` (MediaServer:1 + ContentDirectory:1 + ConnectionManager:1),
  `buildContentDirectoryBrowse(items, baseUrl, objectId, start, count)`
  DIDL-Lite with `res` protocolInfo/size/duration/resolution,

- Cast status catalogue: `CAST_STATUS` — Chromecast (Remote Playback / <!-- req:video-cast-dlna-0038 -->
  Presentation API in Chromium shells; queue/volume/seek ride the
  remote session where the browser offers it, stated plainly),
  AirPlay (`webkitShowPlaybackTargetPicker` in Safari; no web API in
  other browsers), DLNA renderer (full AVTransport control here).

### Server — `packages/server/src/video-cast.ts` <!-- req:video-cast-dlna-0039 -->

Procedures (all host-gated except catalogue): <!-- req:video-cast-dlna-0040 -->

- `castCatalogue` — profiles, cast status, SSDP targets. <!-- req:video-cast-dlna-0041 -->
- `upnpDiscover({ timeoutMs })` — real SSDP M-SEARCH over UDP multicast <!-- req:video-cast-dlna-0042 -->
  239.255.255.250:1900 for MediaServer/MediaRenderer/ContentDirectory/
  AVTransport targets, collects responses for the bounded window,
  fetches each unique description (guarded, 1 MiB cap), returns
  classified devices with control URLs. No devices is a plain empty
  result with the multicast note, never an error.
- `rendererProtocolInfo({ descriptionUrl })` — ConnectionManager <!-- req:video-cast-dlna-0043 -->
  GetProtocolInfo → parsed sink list.
- `rendererPlay({ descriptionUrl, libraryItemId | mediaUrl, title, <!-- req:video-cast-dlna-0044 -->
  profile })` — resolves the renderer's AVTransport control URL,
  decides direct vs transcode from the sink list + library metadata,
  mints/reuses the account DLNA share token, builds the media URL the
  renderer fetches (direct file or `?profile=` transcode stream),
  SetAVTransportURI + Play. External `mediaUrl` must pass the stream
  guard; credentials in URLs are refused.
- `rendererControl({ descriptionUrl, action, seekSec, volume })` — <!-- req:video-cast-dlna-0045 -->
  play/pause/stop/seek/volume/mute/status (transport + position +
  volume read back).
- `dlnaShareCreate({ ttlHours })` / `dlnaShareRevoke` / <!-- req:video-cast-dlna-0046 -->
  `dlnaShareStatus` — per-account in-memory token (random 192-bit,
  expiry, revocable) exposing the account library. Host-gated.

before session auth, token is the credential): <!-- req:video-cast-dlna-0047 -->

  DLNA headers (`transferMode.dlna.org`, `contentFeatures.dlna.org`). <!-- req:video-cast-dlna-0048 -->

Only the token owner's non-missing library items are exposed; paths go <!-- req:video-cast-dlna-0049 -->
through `resolveWorkspacePath` + workspace guard. The share URL is only
reachable where the Dockflow API is reachable (tailnet/LAN) — stated
in the panel; SSDP advertisement of Dockflow itself is not claimed.

### Panel — `VideoCastSection` <!-- req:video-cast-dlna-0050 -->

Sidebar section after Network: Discover renderers/servers (SSDP), <!-- req:video-cast-dlna-0051 -->
device list with kind + control availability, browse a discovered
server (existing `upnpBrowse`, play item), cast current file to a
renderer (profile picker auto/original/1080/720/480/audio, decision
readout), transport controls + volume + status for the active
renderer, DLNA share create/revoke with copyable device.xml URL,
Chromecast (Remote Playback prompt where the browser exposes it) and
AirPlay (target picker where exposed) buttons with honest status text.
Discovered renderers persist to localStorage; the global toolbar gains
a Cast submenu (renderer picker) dispatching to the section, which

Unit tests `.dev/tests/unit/video-cast.test.ts` (SSDP build/classify/dedupe, <!-- req:video-cast-dlna-0052 -->
SOAP builders/parsers/fault, sink parsing, playback decision matrix,
device description + DIDL browse round-trip through the slice-15
`parseDidlLite`, mime/class mapping). Smoke additions in
`.dev/scripts/video-smoke.ts`: procedure presence + MCP projection, SSDP
discover returns cleanly (empty on the VM is fine), DLNA share token
lifecycle against the HTTP handler with a fixture library row is
covered at handler level where DB is available, else token refusal.
