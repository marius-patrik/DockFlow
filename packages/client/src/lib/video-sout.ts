/**
 * Video slice 19 (.agents/notes/plans/video-sout-watch.md): pure stream-output
 * + watch-together engine — destination parsing/multicast, TTL URL
 * options, SDP + RFC 2974 SAP packets, ffmpeg tee duplicate-output
 * grammar, watch-room state machine with drift correction, and
 * hardware-encoder status parsing. No I/O; server and panel share it.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export const SOUT_DESTINATION_KINDS = ['hls', 'http', 'push'] as const;

export interface SoutDestination {
  scheme: string;
  host: string;
  port: number | null;
  multicast: boolean;
}

export function isMulticastHost(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, '').toLowerCase();
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (v4) {
    const first = Number(v4[1]);
    return first >= 224 && first <= 239 && v4.slice(1).every((part) => Number(part) <= 255);
  }
  return clean.startsWith('ff') && clean.includes(':');
}

export function parseSoutDestination(
  url: string,
): { ok: true; destination: SoutDestination } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    ignoreCaughtError(
      'parse sout destination',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return { ok: false, reason: 'Not a valid URL' };
  }
  const scheme = parsed.protocol.replace(':', '');
  if (!['rtmp', 'rtmps', 'srt', 'udp', 'rtp'].includes(scheme))
    return {
      ok: false,
      reason: `Scheme ${scheme} not supported for stream-out (rtmp/rtmps/srt/udp/rtp)`,
    };
  if (!parsed.hostname) return { ok: false, reason: 'Missing destination host' };
  if (url.includes('|') || url.includes('\n'))
    return { ok: false, reason: 'Destination URL must not contain | or newlines' };
  return {
    ok: true,
    destination: {
      scheme,
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : null,
      multicast: isMulticastHost(parsed.hostname),
    },
  };
}

export function clampTtl(ttl: number | null | undefined): number | null {
  if (ttl === null || ttl === undefined || !Number.isFinite(ttl)) return null;
  return Math.min(255, Math.max(1, Math.round(ttl)));
}

/** TTL is an ffmpeg udp-protocol option carried in the URL query.
 * Other schemes keep the URL and report a warning instead of
 * silently dropping the setting. */
export function applySoutUrlOptions(
  url: string,
  options: { ttl?: number | null },
): { url: string; warnings: string[] } {
  const ttl = clampTtl(options.ttl);
  if (ttl === null) return { url, warnings: [] };
  const parsed = parseSoutDestination(url);
  if (!parsed.ok) return { url, warnings: [parsed.reason] };
  if (!['udp', 'rtp'].includes(parsed.destination.scheme))
    return {
      url,
      warnings: [`TTL applies to udp/rtp destinations, not ${parsed.destination.scheme}`],
    };
  const target = new URL(url);
  target.searchParams.set('ttl', String(ttl));
  return { url: target.toString(), warnings: [] };
}

export interface SdpInput {
  name: string;
  host: string;
  port: number;
  originIp: string;
  ttl?: number | null;
  sessionId?: number;
  version?: number;
}

export function buildSdp(input: SdpInput): string {
  const name = input.name.replace(/[\r\n]/g, ' ').trim() || 'Dockflow stream';
  const ttl = clampTtl(input.ttl);
  const connection =
    isMulticastHost(input.host) && ttl !== null
      ? `c=IN IP4 ${input.host}/${ttl}`
      : `c=IN IP4 ${input.host}`;
  return [
    'v=0',
    `o=- ${input.sessionId ?? 1} ${input.version ?? 1} IN IP4 ${input.originIp}`,
    `s=${name}`,
    'i=Dockflow stream output (MPEG-TS)',
    connection,
    't=0 0',
    'a=tool:dockflow',
    'a=recvonly',
    `m=video ${input.port} RTP/AVP 33`,
    'a=rtpmap:33 MP2T/90000',
    '',
  ].join('\r\n');
}

function ipv4Bytes(ip: string): number[] {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255))
    return [127, 0, 0, 1];
  return parts;
}

/** RFC 2974 SAP packet: V=1, A=0 (IPv4 origin), T=deletion,
 * auth-length 0, message-id hash, origin, payload type, SDP. */
export function buildSapPacket(input: {
  sdp: string;
  originIp: string;
  deletion?: boolean;
  msgIdHash?: number;
}): Uint8Array {
  const payloadType = new TextEncoder().encode('application/sdp\0');
  const body = new TextEncoder().encode(input.sdp);
  const packet = new Uint8Array(8 + payloadType.length + body.length);
  packet[0] = (1 << 5) | (input.deletion ? 0b100 : 0);
  packet[1] = 0;
  const hash = (input.msgIdHash ?? 1) & 0xffff;
  packet[2] = hash >> 8;
  packet[3] = hash & 0xff;
  packet.set(ipv4Bytes(input.originIp), 4);
  packet.set(payloadType, 8);
  packet.set(body, 8 + payloadType.length);
  return packet;
}

export function parseSapHeader(packet: Uint8Array): {
  version: number;
  deletion: boolean;
  msgIdHash: number;
  originIp: string;
  payloadType: string;
  sdp: string;
} | null {
  if (packet.length < 9) return null;
  const rest = new TextDecoder().decode(packet.subarray(8));
  const split = rest.indexOf('\0');
  if (split < 0) return null;
  return {
    version: packet[0]! >> 5,
    deletion: (packet[0]! & 0b100) !== 0,
    msgIdHash: (packet[2]! << 8) | packet[3]!,
    originIp: [...packet.subarray(4, 8)].join('.'),
    payloadType: rest.slice(0, split),
    sdp: rest.slice(split + 1),
  };
}

export interface TeeSlave {
  format: string;
  target: string;
  /** Extra slave muxer options, e.g. hls_time=4. */
  options?: string;
}

/** ffmpeg tee grammar. `onfail=ignore` on every slave: one dead
 * destination never takes the others down with it. Targets with
 * tee metacharacters are refused, never escaped into ambiguity. */
export function buildTeeOutput(slaves: TeeSlave[]): string {
  if (slaves.length === 0) throw new Error('Duplicate output needs at least one destination');
  return slaves
    .map((slave) => {
      if (/[|\n\r]/.test(slave.target))
        throw new Error(`Stream target must not contain | or newlines: ${slave.target}`);
      const extra = slave.options ? `:${slave.options}` : '';
      return `[f=${slave.format}${extra}:onfail=ignore]${slave.target}`;
    })
    .join('|');
}

/* ---------------- watch together ---------------- */

export interface WatchState {
  title: string;
  path: string;
  streamUrl: string | null;
  playing: boolean;
  positionSec: number;
  rate: number;
  durationSec: number | null;
  revision: number;
  updatedAtMs: number;
}

export type WatchCommand =
  | { kind: 'play' }
  | { kind: 'pause' }
  | { kind: 'seek'; positionSec: number }
  | { kind: 'rate'; rate: number }
  | {
      kind: 'title';
      title: string;
      path?: string | undefined;
      durationSec?: number | null | undefined;
    };

export function projectedWatchPosition(state: WatchState, nowMs: number): number {
  const elapsed = state.playing ? Math.max(0, (nowMs - state.updatedAtMs) / 1000) * state.rate : 0;
  const projected = state.positionSec + elapsed;
  return state.durationSec !== null
    ? Math.min(state.durationSec, Math.max(0, projected))
    : Math.max(0, projected);
}

export function applyWatchCommand(
  state: WatchState,
  command: WatchCommand,
  nowMs: number,
): WatchState {
  const current = projectedWatchPosition(state, nowMs);
  const next: WatchState = {
    ...state,
    positionSec: current,
    revision: state.revision + 1,
    updatedAtMs: nowMs,
  };
  switch (command.kind) {
    case 'play':
      next.playing = true;
      break;
    case 'pause':
      next.playing = false;
      break;
    case 'seek':
      next.positionSec = Math.max(
        0,
        state.durationSec !== null
          ? Math.min(state.durationSec, command.positionSec)
          : command.positionSec,
      );
      break;
    case 'rate':
      next.rate = Math.min(4, Math.max(0.25, command.rate));
      break;
    case 'title':
      next.title = command.title.slice(0, 300);
      if (command.path !== undefined) next.path = command.path;
      if (command.durationSec !== undefined) next.durationSec = command.durationSec;
      next.positionSec = 0;
      next.playing = false;
      break;
  }
  return next;
}

/** How a guest player corrects drift against the room clock:
 * ignore sub-perceptual drift, nudge playback rate for small
 * drift, hard-seek when far out. */
export function watchDriftAction(driftSec: number): 'none' | 'nudge' | 'seek' {
  const abs = Math.abs(driftSec);
  if (abs < 0.35) return 'none';
  if (abs <= 2) return 'nudge';
  return 'seek';
}

export function normalizeRoomCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function validateWatchAgent(text: string): string | null {
  const trimmed = text.trim().slice(0, 500);
  return trimmed ? trimmed : null;
}

/* ---------------- hardware encoders ---------------- */

export interface HardwareEncoderFamily {
  id: 'nvenc' | 'qsv' | 'vaapi' | 'videotoolbox' | 'amf';
  label: string;
  compiled: string[];
  usable: boolean;
  status: string;
}

const HW_FAMILIES: Array<{ id: HardwareEncoderFamily['id']; label: string; suffix: string }> = [
  { id: 'nvenc', label: 'NVIDIA NVENC', suffix: '_nvenc' },
  { id: 'qsv', label: 'Intel Quick Sync (QSV)', suffix: '_qsv' },
  { id: 'vaapi', label: 'VAAPI', suffix: '_vaapi' },
  { id: 'videotoolbox', label: 'Apple VideoToolbox', suffix: '_videotoolbox' },
  { id: 'amf', label: 'AMD AMF', suffix: '_amf' },
];

export function hardwareEncoderStatus(
  encodersText: string | null,
  devicePresent: boolean,
): HardwareEncoderFamily[] {
  // Null encoders text means ffmpeg itself is absent on this host: a
  // capability state the catalogue reports plainly, never a server
  // fault (the Video panel queries this on mount, so a host without
  // ffmpeg must still render).
  if (encodersText === null) {
    return HW_FAMILIES.map((family) => ({
      id: family.id,
      label: family.label,
      compiled: [],
      usable: false,
      status: 'ffmpeg is not installed on this server',
    }));
  }
  const names = new Set<string>();
  for (const line of encodersText.split('\n')) {
    const match = /^\s*[VAS.][A-Z.]{5}\s+(\S+)\s/.exec(line);
    if (match) names.add(match[1]!);
  }
  return HW_FAMILIES.map((family) => {
    const compiled = [...names].filter((name) => name.endsWith(family.suffix)).sort();
    const usable = compiled.length > 0 && devicePresent;
    return {
      id: family.id,
      label: family.label,
      compiled,
      usable,
      status:
        compiled.length === 0
          ? 'not compiled into this ffmpeg'
          : usable
            ? 'compiled and a GPU device is present'
            : 'compiled, but no GPU device on this host — software encoders are used',
    };
  });
}
