/**
 * Video slice 15 (.agents/notes/plans/video-player.md): network-streaming
 * remainder (§15) + deinterlace/cadence/frame handling (§16).
 * Pure policy/parsing shared by server (digest auth, UPnP browse,
 * page-URL extraction, cadence probe, MCP) and panel (advanced-open
 * options, cache/reconnect settings, manual quality override).
 * No I/O here.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

// ------------------------------------------------------------- caching ----

export interface CacheSettings {
  liveMs: number;
  fileMs: number;
  discMs: number;
  networkMs: number;
}
export const DEFAULT_CACHE: CacheSettings = {
  liveMs: 1000,
  fileMs: 300,
  discMs: 300,
  networkMs: 1000,
};
// ----------------------------------------------------------- reconnect ----

export interface ReconnectPolicy {
  maxRetries: number;
  baseDelayMs: number;
  capMs: number;
}
export const DEFAULT_RECONNECT: ReconnectPolicy = {
  maxRetries: 5,
  baseDelayMs: 1000,
  capMs: 30_000,
};
export interface ReconnectPlan {
  shouldRetry: boolean;
  delayMs: number;
  /** VOD resumes here; live rejoins at the edge instead. */
  resumeAtSec: number | null;
  seekToLiveEdge: boolean;
  giveUpReason: string | null;
}
// -------------------------------------------------------- advanced open ----

export interface AdvancedOpenOptions {
  headers: Record<string, string>;
  proxyUrl: string | null;
  username: string | null;
  /** Password travels per-open only; never persisted by callers. */
  hasPassword: boolean;
}
export const ADVANCED_HEADERS = new Set([
  'user-agent',
  'referer',
  'cookie',
  'authorization',
  'accept-language',
]);
// ---------------------------------------------------------- digest auth ----

export interface DigestChallenge {
  realm: string;
  nonce: string;
  qop: string | null;
  algorithm: string;
  opaque: string | null;
  stale: boolean;
}
// ------------------------------------------------------ quality override ----

export interface QualityVariant {
  uri: string;
  bandwidth: number | null;
  width: number | null;
  height: number | null;
}
export interface QualityOverride {
  mode: 'auto' | 'cap' | 'exact';
  maxHeight: number | null;
  maxBandwidth: number | null;
  exactUri: string | null;
}
// ------------------------------------------------------------------ SAP ----

export interface SapSession {
  name: string;
  address: string;
  port: number;
  media: string;
  codec: string | null;
  payloadType: number | null;
  clockRate: number | null;
  channels: number | null;
  url: string;
}
// ------------------------------------------------------------- page URLs ----

export type PageSite = 'youtube' | 'vimeo' | 'twitch' | 'dailymotion' | 'other';
export interface PageUrlInfo {
  site: PageSite;
  videoId: string | null;
  /** Extraction runs through yt-dlp server-side; rights stay the user's. */
  extractor: 'yt-dlp' | null;
  note: string;
}
// ----------------------------------------------------------------- UPnP ----

export interface UpnpDevice {
  friendlyName: string | null;
  manufacturer: string | null;
  modelName: string | null;
  deviceType: string | null;
  contentDirectoryControlUrl: string | null;
  avTransportControlUrl: string | null;
  renderingControlUrl: string | null;
  connectionManagerControlUrl: string | null;
}
export interface UpnpItem {
  id: string;
  parentId: string | null;
  title: string;
  kind: 'container' | 'item';
  resourceUrl: string | null;
  mimeType: string | null;
  durationSec: number | null;
  sizeBytes: number | null;
  childCount: number | null;
}
// --------------------------------------------------------- frame handling ----

export interface CadenceInput {
  fieldOrder: string | null;
  avgFps: number | null;
  rFps: number | null;
  height: number | null;
}
export interface CadenceAnalysis {
  interlaced: boolean;
  fieldOrder: 'tff' | 'bff' | 'progressive' | 'unknown';
  variableFrameRate: boolean;
  telecineHint: boolean;
  fps: number | null;
  recommendation: string;
}
export type DeinterlaceSetting = 'auto' | 'off' | string;
export interface FrameFilterOptions {
  deinterlaceMode: string;
  fieldOrderOverride: 'auto' | 'tff' | 'bff';
  doubleRate: boolean;
  decimate: boolean;
  detelecine: boolean;
}
export interface FramePolicy {
  action: 'keep' | 'drop' | 'duplicate';
  vsync: 'cfr' | 'vfr' | 'passthrough';
  reason: string;
}
