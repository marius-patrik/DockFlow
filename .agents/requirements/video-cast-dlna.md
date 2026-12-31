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
