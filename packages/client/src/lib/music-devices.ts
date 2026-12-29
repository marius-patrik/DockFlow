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

const DEVICE_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function isMusicDeviceId(value: unknown): value is string {
  return typeof value === 'string' && DEVICE_ID_RE.test(value);
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/** Classify a client from its user agent + platform hints. */
export function detectDeviceKind(userAgent: string, platform = ''): MusicDeviceKind {
  const ua = `${userAgent} ${platform}`;
  if (/smarttv|smart-tv|hbbtv|appletv|android tv|googletv|fire ?tv|roku/i.test(ua)) return 'tv';
  if (/ipad|tablet|kindle|silk/i.test(ua)) return 'tablet';
  if (/iphone|ipod|android.*mobile|windows phone|mobile/i.test(ua)) return 'phone';
  if (/electron|tauri/i.test(ua)) return 'desktop';
  if (/mozilla|chrome|safari|firefox|edge/i.test(ua)) return 'browser';
  return 'unknown';
}

/** Friendly default name, e.g. "Chrome on macOS", "Safari on iPhone". */
const BROWSER_NAMES: Array<[RegExp, string]> = [
  [/edg\//i, 'Edge'],
  [/firefox/i, 'Firefox'],
  [/chrome|chromium/i, 'Chrome'],
  [/safari/i, 'Safari'],
];
const OS_NAMES: Array<[RegExp, string]> = [
  [/iphone/i, 'iPhone'],
  [/ipad/i, 'iPad'],
  [/android/i, 'Android'],
  [/mac os|macintosh/i, 'macOS'],
  [/windows/i, 'Windows'],
  [/linux/i, 'Linux'],
];

export function defaultDeviceName(userAgent: string, platform = ''): string {
  const browser = BROWSER_NAMES.find(([pattern]) => pattern.test(userAgent))?.[1] ?? '';
  const os =
    OS_NAMES.find(([pattern]) => pattern.test(userAgent))?.[1] ??
    (/mac/i.test(platform) ? 'macOS' : '');
  if (browser && os) return `${browser} on ${os}`;
  return browser || os || 'Dockflow device';
}

export function normalizeDeviceName(value: unknown, fallback: string): string {
  const name = text(value, 60).trim();
  return name || fallback;
}

export function emptyDeviceState(): MusicDeviceState {
  return {
    trackId: null,
    title: '',
    artist: '',
    album: '',
    artworkUrl: null,
    playing: false,
    positionSec: 0,
    durationSec: 0,
    volume: 1,
    muted: false,
    queueLength: 0,
    queueIndex: -1,
    contextLabel: '',
    outputLabel: '',
    outputLatencyMs: 0,
  };
}

/** Validate/clamp a heartbeat state; junk degrades to the empty state. */
export function normalizeDeviceState(input: unknown): MusicDeviceState {
  const raw = (input ?? {}) as Record<string, unknown>;
  const durationSec = clamp(raw.durationSec, 0, 24 * 3600, 0);
  return {
    trackId:
      typeof raw.trackId === 'number' && Number.isInteger(raw.trackId) && raw.trackId > 0
        ? raw.trackId
        : null,
    title: text(raw.title, 300),
    artist: text(raw.artist, 300),
    album: text(raw.album, 300),
    artworkUrl: typeof raw.artworkUrl === 'string' ? raw.artworkUrl.slice(0, 2048) : null,
    playing: raw.playing === true,
    positionSec: clamp(raw.positionSec, 0, durationSec > 0 ? durationSec : 24 * 3600, 0),
    durationSec,
    volume: clamp(raw.volume, 0, 1, 1),
    muted: raw.muted === true,
    queueLength: Math.floor(clamp(raw.queueLength, 0, 100_000, 0)),
    queueIndex: Math.floor(clamp(raw.queueIndex, -1, 100_000, -1)),
    contextLabel: text(raw.contextLabel, 200),
    outputLabel: text(raw.outputLabel, 200),
    outputLatencyMs: clamp(raw.outputLatencyMs, 0, 2000, 0),
  };
}

export function deviceOnline(
  record: Pick<MusicDeviceRecord, 'lastSeenMs'>,
  nowMs: number,
): boolean {
  return nowMs - record.lastSeenMs <= DEVICE_ONLINE_MS;
}

/**
 * Position a device should be at now, extrapolated from its last
 * heartbeat so remote views tick smoothly between heartbeats.
 */
export function extrapolatedPositionSec(record: MusicDeviceRecord, nowMs: number): number {
  const { state } = record;
  if (!state.playing) return state.positionSec;
  const elapsed = Math.max(0, (nowMs - record.lastSeenMs) / 1000);
  const position = state.positionSec + elapsed;
  return state.durationSec > 0 ? Math.min(position, state.durationSec) : position;
}

/**
 * Bluetooth / wireless outputs add audible delay; when the platform
 * reports output latency (or the label looks wireless) a transfer
 * seeks slightly ahead so the receiving device lands on the beat the
 * sender was hearing.
 */
export function latencyCompensationSec(state: MusicDeviceState): number {
  if (state.outputLatencyMs > 0) return Math.min(0.5, state.outputLatencyMs / 1000);
  if (/bluetooth|airpods|buds|wireless|bt\b/i.test(state.outputLabel)) return 0.2;
  return 0;
}

export function isWirelessOutput(label: string): boolean {
  return /bluetooth|airpods|buds|wireless|airplay|cast/i.test(label);
}

const COMMAND_TYPES: MusicDeviceCommandType[] = [
  'play',
  'pause',
  'toggle',
  'next',
  'previous',
  'seek',
  'volume',
  'transfer',
];

export function normalizeTransferPayload(input: unknown): MusicTransferPayload | null {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > 5000) return null;
  const items = raw.items.map((entry) => {
    const item = (entry ?? {}) as Record<string, unknown>;
    return {
      trackId:
        typeof item.trackId === 'number' && Number.isInteger(item.trackId) && item.trackId > 0
          ? item.trackId
          : null,
      title: text(item.title, 300),
      artist: text(item.artist, 300),
      artworkUrl: typeof item.artworkUrl === 'string' ? item.artworkUrl.slice(0, 2048) : null,
      url: typeof item.url === 'string' ? item.url.slice(0, 4096) : null,
      durationMs:
        typeof item.durationMs === 'number' && Number.isFinite(item.durationMs)
          ? Math.max(0, item.durationMs)
          : null,
    };
  });
  if (items.some((item) => !item.title)) return null;
  return {
    items,
    currentIndex: Math.floor(clamp(raw.currentIndex, 0, items.length - 1, 0)),
    contextLabel: text(raw.contextLabel, 200),
    shuffle: raw.shuffle === true,
    repeat: raw.repeat === 'all' || raw.repeat === 'one' ? raw.repeat : 'off',
    positionSec: clamp(raw.positionSec, 0, 24 * 3600, 0),
    playing: raw.playing !== false,
    volume: clamp(raw.volume, 0, 1, 1),
  };
}

/** Validate a remote command; returns null for anything malformed. */
export function normalizeDeviceCommand(
  input: unknown,
  meta: { id: string; fromDeviceId: string; createdAtMs: number },
): MusicDeviceCommand | null {
  const raw = (input ?? {}) as Record<string, unknown>;
  const type = raw.type as MusicDeviceCommandType;
  if (!COMMAND_TYPES.includes(type)) return null;
  const command: MusicDeviceCommand = { ...meta, type };
  if (type === 'seek') {
    if (typeof raw.seekSec !== 'number' || !Number.isFinite(raw.seekSec)) return null;
    command.seekSec = clamp(raw.seekSec, 0, 24 * 3600, 0);
  }
  if (type === 'volume') {
    if (typeof raw.volume !== 'number' || !Number.isFinite(raw.volume)) return null;
    command.volume = clamp(raw.volume, 0, 1, 1);
  }
  if (type === 'transfer') {
    const transfer = normalizeTransferPayload(raw.transfer);
    if (!transfer) return null;
    command.transfer = transfer;
  }
  return command;
}

/**
 * Build the transfer payload that hands this device's queue to
 * another device at the extrapolated position (plus latency
 * compensation), so playback continues where it left off.
 */
export function buildTransferPayload(args: {
  queue: {
    items: MusicTransferPayload['items'];
    currentIndex: number;
    contextLabel: string;
    shuffle: boolean;
    repeat: 'off' | 'all' | 'one';
  };
  record: MusicDeviceRecord;
  nowMs: number;
}): MusicTransferPayload | null {
  if (args.queue.items.length === 0) return null;
  const position =
    extrapolatedPositionSec(args.record, args.nowMs) +
    (args.record.state.playing ? latencyCompensationSec(args.record.state) : 0);
  return normalizeTransferPayload({
    ...args.queue,
    positionSec: position,
    playing: args.record.state.playing,
    volume: args.record.state.volume,
  });
}

/** Sort for display: online first, playing first, then most recent. */
export function sortDevices(records: MusicDeviceRecord[], nowMs: number): MusicDeviceRecord[] {
  return [...records].sort((a, b) => {
    const onlineA = deviceOnline(a, nowMs) ? 0 : 1;
    const onlineB = deviceOnline(b, nowMs) ? 0 : 1;
    if (onlineA !== onlineB) return onlineA - onlineB;
    const playingA = a.state.playing ? 0 : 1;
    const playingB = b.state.playing ? 0 : 1;
    if (playingA !== playingB) return playingA - playingB;
    return b.lastSeenMs - a.lastSeenMs;
  });
}
