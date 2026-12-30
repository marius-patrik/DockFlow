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
export interface SdpInput {
  name: string;
  host: string;
  port: number;
  originIp: string;
  ttl?: number | null;
  sessionId?: number;
  version?: number;
}
export interface TeeSlave {
  format: string;
  target: string;
  /** Extra slave muxer options, e.g. hls_time=4. */
  options?: string;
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
/* ---------------- hardware encoders ---------------- */

export interface HardwareEncoderFamily {
  id: 'nvenc' | 'qsv' | 'vaapi' | 'videotoolbox' | 'amf';
  label: string;
  compiled: string[];
  usable: boolean;
  status: string;
}
export const HW_FAMILIES: Array<{
  id: HardwareEncoderFamily['id'];
  label: string;
  suffix: string;
}> = [
  { id: 'nvenc', label: 'NVIDIA NVENC', suffix: '_nvenc' },
  { id: 'qsv', label: 'Intel Quick Sync (QSV)', suffix: '_qsv' },
  { id: 'vaapi', label: 'VAAPI', suffix: '_vaapi' },
  { id: 'videotoolbox', label: 'Apple VideoToolbox', suffix: '_videotoolbox' },
  { id: 'amf', label: 'AMD AMF', suffix: '_amf' },
];
