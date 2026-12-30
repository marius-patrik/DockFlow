/**
 * Music slice 18: devices & remote control (Connect-style).
 * Pure logic: device identity/kind detection, heartbeat state
 * normalisation, online classification, extrapolated playback
 * position, remote-command validation, transfer payloads and
 * output-latency compensation. Server registry in
 * `packages/server/src/music-devices.ts`; panel view in
 * `packages/client/src/components/music/music-devices-view.tsx`.
 */
export type MusicDeviceKind = 'browser' | 'desktop' | 'phone' | 'tablet' | 'tv' | 'unknown';
export interface MusicDeviceState {
  trackId: number | null;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  playing: boolean;
  positionSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  queueLength: number;
  queueIndex: number;
  contextLabel: string;
  /** Label of the current audio output, when the platform exposes it. */
  outputLabel: string;
  /** Output latency in ms (AudioContext.outputLatency), 0 when unknown. */
  outputLatencyMs: number;
}
export interface MusicDeviceRecord {
  deviceId: string;
  name: string;
  kind: MusicDeviceKind;
  firstSeenMs: number;
  lastSeenMs: number;
  state: MusicDeviceState;
}
export type MusicDeviceCommandType =
  'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'seek' | 'volume' | 'transfer';
export interface MusicTransferPayload {
  items: Array<{
    trackId: number | null;
    title: string;
    artist: string;
    artworkUrl: string | null;
    url: string | null;
    durationMs: number | null;
  }>;
  currentIndex: number;
  contextLabel: string;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  positionSec: number;
  playing: boolean;
  volume: number;
}
export interface MusicDeviceCommand {
  id: string;
  type: MusicDeviceCommandType;
  fromDeviceId: string;
  createdAtMs: number;
  seekSec?: number;
  volume?: number;
  transfer?: MusicTransferPayload;
}
/** A device counts as online while heartbeats are this fresh. */
export const DEVICE_ONLINE_MS = 15_000;
/** Offline devices are forgotten after this long without a heartbeat. */
export const DEVICE_FORGET_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_DEVICES_PER_ACCOUNT = 32;
export const MAX_QUEUED_COMMANDS = 32;
export const DEVICE_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
/** Friendly default name, e.g. "Chrome on macOS", "Safari on iPhone". */
export const BROWSER_NAMES: Array<[RegExp, string]> = [
  [/edg\//i, 'Edge'],
  [/firefox/i, 'Firefox'],
  [/chrome|chromium/i, 'Chrome'],
  [/safari/i, 'Safari'],
];
export const OS_NAMES: Array<[RegExp, string]> = [
  [/iphone/i, 'iPhone'],
  [/ipad/i, 'iPad'],
  [/android/i, 'Android'],
  [/mac os|macintosh/i, 'macOS'],
  [/windows/i, 'Windows'],
  [/linux/i, 'Linux'],
];
export const COMMAND_TYPES: MusicDeviceCommandType[] = [
  'play',
  'pause',
  'toggle',
  'next',
  'previous',
  'seek',
  'volume',
  'transfer',
];
