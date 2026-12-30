/**
 * Video slice 5 (.agents/notes/plans/video-player.md §9.5): network breadth.
 * Pure classification + manifest/feed parsing shared by the server
 * (probe/relay decisions, MCP) and the panel (open-URL routing).
 * No I/O here — fetching lives in packages/server/src/video-network.ts behind
 * the SSRF guard; ffmpeg relaying lives there too.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type StreamKind =
  | 'hls'
  | 'dash'
  | 'progressive'
  | 'rtsp'
  | 'rtmp'
  | 'srt'
  | 'rtp-udp'
  | 'ftp'
  | 'webdav'
  | 'podcast'
  | 'radio'
  | 'unsupported'
  | 'unknown';
export interface StreamClassification {
  kind: StreamKind;
  scheme: string;
  /** Playable by Shaka/<video> directly in the browser. */
  directPlayable: boolean;
  /** Needs the server ffmpeg relay (→ HLS) to play in the browser. */
  needsRelay: boolean;
  liveHint: boolean;
  label: string;
  /** Human reason when unsupported/unknown; null otherwise. */
  reason: string | null;
}
export const RELAY_SCHEMES: Record<string, StreamKind> = {
  rtsp: 'rtsp',
  rtsps: 'rtsp',
  rtmp: 'rtmp',
  rtmps: 'rtmp',
  srt: 'srt',
  rtp: 'rtp-udp',
  udp: 'rtp-udp',
  tcp: 'rtp-udp',
  ftp: 'ftp',
  ftps: 'ftp',
  sftp: 'ftp',
};
export const UNSUPPORTED_SCHEMES: Record<string, string> = {
  mms: 'MMS/MMSH is a legacy Microsoft protocol with no maintained open client; use the HTTP/HLS version of the stream if one exists.',
  mmsh: 'MMS/MMSH is a legacy Microsoft protocol with no maintained open client; use the HTTP/HLS version of the stream if one exists.',
  smb: 'SMB shares are reached through an SSH host (mount or SFTP) rather than a direct stream URL.',
  nfs: 'NFS exports are reached through an SSH host mount rather than a direct stream URL.',
  magnet: 'Magnet links are handled by the Music acquisition flow, not the video player.',
};
export const MEDIA_EXTENSIONS =
  /\.(mp4|m4v|mov|webm|mkv|avi|mpg|mpeg|ts|m2ts|mp3|m4a|aac|ogg|oga|opus|flac|wav)(\?|#|$)/i;
// ---------------------------------------------------------------- HLS ----

export interface HlsVariant {
  uri: string;
  bandwidth: number | null;
  averageBandwidth: number | null;
  width: number | null;
  height: number | null;
  codecs: string | null;
  frameRate: number | null;
  audioGroup: string | null;
  subtitlesGroup: string | null;
}
export interface HlsMediaRendition {
  type: string;
  groupId: string;
  name: string;
  language: string | null;
  uri: string | null;
  isDefault: boolean;
}
export interface HlsMaster {
  isMaster: boolean;
  isLive: boolean;
  variants: HlsVariant[];
  media: HlsMediaRendition[];
  targetDurationSec: number | null;
  segmentCount: number;
}
// --------------------------------------------------------------- DASH ----

export interface DashRepresentation {
  id: string;
  bandwidth: number | null;
  width: number | null;
  height: number | null;
  codecs: string | null;
  mimeType: string | null;
}
export interface DashManifest {
  isLive: boolean;
  durationSec: number | null;
  representations: DashRepresentation[];
}
// ------------------------------------------------------------ podcast ----

export interface PodcastEpisode {
  title: string;
  url: string;
  type: string | null;
  durationSec: number | null;
  publishedAt: string | null;
  guid: string | null;
}
export interface PodcastFeed {
  title: string;
  description: string | null;
  episodes: PodcastEpisode[];
}
// -------------------------------------------------------------- radio ----

export interface RadioStation {
  name: string;
  url: string;
  genre: string | null;
  bitrateKbps: number | null;
  codec: string | null;
}
// ------------------------------------------------------- errors/retry ----

export interface NetworkErrorInfo {
  message: string;
  retryable: boolean;
  action: 'retry' | 'edit-url' | 'check-credentials' | 'none';
}
