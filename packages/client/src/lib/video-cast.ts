/**
 * Video slice 20 (parity §24): UPnP/DLNA discovery, renderer control
 * and Dockflow-as-DLNA-server documents, plus Chromecast/AirPlay
 * status. Pure engine shared by server procedures, the panel section
 * and unit tests; the server owns sockets, fetching and ffmpeg.
 * Contract: .agents/requirements/video-cast-dlna.md.
 */
// ----------------------------------------------------------------- SSDP ----

export const SSDP_MULTICAST_HOST = '239.255.255.250';
export const SSDP_PORT = 1900;
export const SSDP_SEARCH_TARGETS = [
  'urn:schemas-upnp-org:device:MediaRenderer:1',
  'urn:schemas-upnp-org:device:MediaServer:1',
  'urn:schemas-upnp-org:service:ContentDirectory:1',
  'urn:schemas-upnp-org:service:AVTransport:1',
] as const;
export type SsdpDeviceKind =
  'media-renderer' | 'media-server' | 'content-directory' | 'av-transport' | 'other';
export interface SsdpResponse {
  location: string | null;
  server: string | null;
  searchTarget: string | null;
  usn: string | null;
}
export const AV_TRANSPORT_SERVICE = 'urn:schemas-upnp-org:service:AVTransport:1';
export const RENDERING_CONTROL_SERVICE = 'urn:schemas-upnp-org:service:RenderingControl:1';
export const CONNECTION_MANAGER_SERVICE = 'urn:schemas-upnp-org:service:ConnectionManager:1';
export const CONTENT_DIRECTORY_SERVICE = 'urn:schemas-upnp-org:service:ContentDirectory:1';
export interface RendererMediaMetadata {
  title: string;
  mimeType: string;
  durationSec: number | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
}
export type RendererAction =
  'play' | 'pause' | 'stop' | 'seek' | 'volume' | 'mute' | 'unmute' | 'status';
export interface TransportInfo {
  state: string | null;
  status: string | null;
  speed: string | null;
}
export interface PositionInfo {
  trackUri: string | null;
  durationSec: number | null;
  positionSec: number | null;
}
// ------------------------------------------------------ renderer profiles ----

export interface SinkProtocol {
  mimeType: string;
  dlnaProfile: string | null;
}
export interface RendererProfile {
  id: 'original' | '1080p' | '720p' | '480p' | 'audio';
  label: string;
  maxHeight: number | null;
  maxBitrateKbps: number | null;
  container: string;
  videoCodec: string | null;
  audioCodec: string;
  mimeType: string;
}
export const RENDERER_PROFILES: RendererProfile[] = [
  {
    id: 'original',
    label: 'Original (direct play)',
    maxHeight: null,
    maxBitrateKbps: null,
    container: 'source',
    videoCodec: null,
    audioCodec: 'source',
    mimeType: 'video/mp4',
  },
  {
    id: '1080p',
    label: '1080p H.264/AAC (MPEG-TS)',
    maxHeight: 1080,
    maxBitrateKbps: 12000,
    container: 'mpegts',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    mimeType: 'video/mpeg',
  },
  {
    id: '720p',
    label: '720p H.264/AAC (MPEG-TS)',
    maxHeight: 720,
    maxBitrateKbps: 6000,
    container: 'mpegts',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    mimeType: 'video/mpeg',
  },
  {
    id: '480p',
    label: '480p H.264/AAC (MPEG-TS)',
    maxHeight: 480,
    maxBitrateKbps: 2500,
    container: 'mpegts',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    mimeType: 'video/mpeg',
  },
  {
    id: 'audio',
    label: 'Audio only (AAC)',
    maxHeight: 0,
    maxBitrateKbps: 192,
    container: 'adts',
    videoCodec: null,
    audioCodec: 'aac',
    mimeType: 'audio/aac',
  },
];
export const DIRECT_VIDEO_CODECS = new Set(['h264', 'hevc', 'mpeg2video', 'mpeg4', 'vp9', 'av1']);
export const DIRECT_CONTAINERS: Record<string, string> = {
  mp4: 'video/mp4',
  mov: 'video/mp4',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  ts: 'video/mpeg',
  m2ts: 'video/mpeg',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg',
  wmv: 'video/x-ms-wmv',
};
export interface RendererSource {
  container: string | null;
  videoCodec: string | null;
  height: number | null;
  bitrateKbps: number | null;
  mimeType: string;
}
export interface RendererDecision {
  mode: 'direct' | 'transcode';
  profile: RendererProfile;
  reason: string;
}
export interface DlnaLibraryItem {
  id: number;
  title: string;
  kind: string;
  durationSec: number | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  mimeType: string;
}
// ------------------------------------------------------------- cast status ----

export const CAST_STATUS = {
  chromecast:
    'Chromecast rides the browser Remote Playback / Presentation API where the shell exposes it (Chromium-family); the remote session owns queue, volume and seek there. No Cast SDK is bundled, so browsers without the API state it plainly.',
  airplay:
    'AirPlay uses the Safari playback-target picker where the browser exposes it; other browsers have no web AirPlay API and state it plainly.',
  dlnaRenderer:
    'DLNA renderers get full AVTransport control here: play, pause, stop, seek, volume, mute and status, with per-device transcode fallback.',
  dlnaServer:
    'Dockflow exposes the account library as a tokenised DLNA media server (device description, ContentDirectory browse, Range streaming, transcode profiles). The URL works wherever the Dockflow API is reachable (tailnet/LAN); Dockflow does not SSDP-advertise itself.',
} as const;
