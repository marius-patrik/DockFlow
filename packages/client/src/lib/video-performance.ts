/**
 * Video slice 26 (parity §29): performance & reliability engine.
 * Pure — budgets, sample verdicts, ladder fallback, cache caps and
 * eviction, fair transcode queueing, crash recovery, long-session
 * health and transcode cost all read from here (panel, server
 * procedures auto-MCP, tests).
 */

export type StartupKind = 'direct' | 'remux' | 'transcode-first-segment' | 'seek';

export const VIDEO_PERFORMANCE_BUDGETS: Record<StartupKind, number> = {
  direct: 500,
  remux: 1000,
  'transcode-first-segment': 3000,
  seek: 300,
};

export interface SampleAssessment {
  kind: StartupKind;
  budgetMs: number;
  count: number;
  p50Ms: number | null;
  p95Ms: number | null;
  maxMs: number | null;
  verdict: 'within-budget' | 'over-budget' | 'no-samples';
}

export interface LadderFallback {
  maxHeight: number | null;
  realtime: boolean;
  reason: string;
}

export const VIDEO_MEMORY_CAPS = {
  segmentCacheBytes: 4 * 1024 * 1024 * 1024,
  storyboardCacheBytes: 512 * 1024 * 1024,
  encoderSlots: 2,
  sessionsPerAccount: 16,
} as const;

export interface CacheEntry {
  key: string;
  bytes: number;
  lastUsedAtMs: number;
  pinned?: boolean | undefined;
}

export interface TranscodeJob {
  id: string;
  accountId: string;
  state: 'queued' | 'running' | 'done' | 'cancelled';
  queuedAtMs: number;
}

export interface RecoveryPlan {
  restartAtSec: number;
  preserveQueue: boolean;
  notice: string;
}

export interface SessionSample {
  atSec: number;
  heapMb: number;
}

export interface SessionHealth {
  slopeMbPerHour: number | null;
  projected8hMb: number | null;
  verdict: 'stable' | 'growing' | 'insufficient-samples';
}

export interface TranscodeCost {
  cpuSeconds: number;
  wattHours: number;
  label: string;
}

export const VIDEO_PERFORMANCE_CATALOGUE = [
  { line: 'Direct-play starts < 500 ms on tailnet', mechanism: 'budget + p95 sample assessment' },
  {
    line: 'Remux < 1 s; transcode first segment < 3 s',
    mechanism: 'budget + p95 sample assessment',
  },
  { line: 'Seek < 300 ms to first frame', mechanism: 'budget + p95 sample assessment' },
  {
    line: '4K HEVC realtime or honest ladder fallback',
    mechanism: 'realtime-factor ladder cap with stated reason',
  },
  {
    line: 'Panel chunk lazy + prefetched',
    mechanism: 'lazy panel registry + idle prefetch',
  },
  {
    line: 'Memory caps: caches + job concurrency',
    mechanism: 'VIDEO_MEMORY_CAPS + LRU eviction plan',
  },
  {
    line: 'Simultaneous transcodes queued fairly + cancel',
    mechanism: 'round-robin per account, cooperative cancel',
  },
  {
    line: 'Pipeline crash recovery at position',
    mechanism: 'restart at position−2 s, queue kept, notice shown',
  },
  {
    line: 'Long-session stability verified',
    mechanism: 'heap-slope health check with 8 h projection',
  },
  {
    line: 'Battery/thermal cost surfaced',
    mechanism: 'CPU-seconds + Wh estimate with assumptions stated',
  },
] as const;
