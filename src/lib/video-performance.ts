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

function percentile(sorted: number[], fraction: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1));
  return sorted[index] ?? 0;
}

/** Assess measured startup/seek samples against the §29 budget.
 * Within-budget requires p95 at or under budget — one fast sample
 * never proves the budget. Junk (negative/NaN) samples are dropped. */
export function assessSamples(kind: StartupKind, samplesMs: number[]): SampleAssessment {
  const clean = samplesMs
    .filter((value) => Number.isFinite(value) && value >= 0)
    .sort((a, b) => a - b);
  const budgetMs = VIDEO_PERFORMANCE_BUDGETS[kind];
  if (clean.length === 0) {
    return {
      kind,
      budgetMs,
      count: 0,
      p50Ms: null,
      p95Ms: null,
      maxMs: null,
      verdict: 'no-samples',
    };
  }
  const p95Ms = percentile(clean, 0.95);
  return {
    kind,
    budgetMs,
    count: clean.length,
    p50Ms: percentile(clean, 0.5),
    p95Ms,
    maxMs: clean[clean.length - 1] ?? null,
    verdict: p95Ms <= budgetMs ? 'within-budget' : 'over-budget',
  };
}

export interface LadderFallback {
  maxHeight: number | null;
  realtime: boolean;
  reason: string;
}

/**
 * Honest quality ladder: a source keeps its native rung only when the
 * measured encode speed is realtime (factor ≥ 1×). Below that the cap
 * steps down so playback never stalls waiting for the encoder; the
 * reason is stated for the job UI instead of silently degrading.
 */
export function ladderFallback(input: {
  sourceHeight: number;
  codec: string;
  realtimeFactor: number;
}): LadderFallback {
  const factor = Number.isFinite(input.realtimeFactor) ? input.realtimeFactor : 0;
  if (factor >= 1) {
    return {
      maxHeight: null,
      realtime: true,
      reason: `${input.codec} ${input.sourceHeight}p encodes at ${factor.toFixed(2)}× realtime; native rung kept.`,
    };
  }
  const cap = factor >= 0.6 ? 1080 : factor >= 0.35 ? 720 : 480;
  const maxHeight = Math.min(cap, input.sourceHeight);
  return {
    maxHeight,
    realtime: false,
    reason: `${input.codec} ${input.sourceHeight}p encodes at ${factor.toFixed(2)}× realtime on this host; ladder capped at ${maxHeight}p so playback stays ahead of the encoder.`,
  };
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

/** LRU eviction plan: oldest unpinned entries first until the cache
 * fits the cap. Pinned (active session) entries are never evicted;
 * if pinned alone exceed the cap the plan says so honestly. */
export function cacheEvictionPlan(
  entries: CacheEntry[],
  capBytes: number,
): { evict: string[]; keptBytes: number; overCapByPinnedBytes: number } {
  const total = entries.reduce((sum, entry) => sum + Math.max(0, entry.bytes), 0);
  if (total <= capBytes) return { evict: [], keptBytes: total, overCapByPinnedBytes: 0 };
  const evictable = entries
    .filter((entry) => !entry.pinned)
    .sort((a, b) => a.lastUsedAtMs - b.lastUsedAtMs);
  const evict: string[] = [];
  let keptBytes = total;
  for (const entry of evictable) {
    if (keptBytes <= capBytes) break;
    evict.push(entry.key);
    keptBytes -= Math.max(0, entry.bytes);
  }
  return {
    evict,
    keptBytes,
    overCapByPinnedBytes: Math.max(0, keptBytes - capBytes),
  };
}

export interface TranscodeJob {
  id: string;
  accountId: string;
  state: 'queued' | 'running' | 'done' | 'cancelled';
  queuedAtMs: number;
}

/**
 * Fair queue order: round-robin across accounts (oldest job per
 * account first, then second-oldest, …) so one account's batch cannot
 * starve another's single job. Running jobs keep their slots; the
 * returned order is the queued jobs in start order.
 */
export function fairQueueOrder(jobs: TranscodeJob[]): string[] {
  const byAccount = new Map<string, TranscodeJob[]>();
  for (const job of jobs.filter((entry) => entry.state === 'queued')) {
    const list = byAccount.get(job.accountId) ?? [];
    list.push(job);
    byAccount.set(job.accountId, list);
  }
  for (const list of byAccount.values()) list.sort((a, b) => a.queuedAtMs - b.queuedAtMs);
  const order: string[] = [];
  let round = 0;
  for (;;) {
    let progressed = false;
    for (const list of byAccount.values()) {
      const job = list[round];
      if (job) {
        order.push(job.id);
        progressed = true;
      }
    }
    if (!progressed) return order;
    round += 1;
  }
}

/** Cancel semantics: queued jobs drop out; running jobs are flagged
 * for cooperative cancel (encoder killed at next segment boundary). */
export function cancelJob(
  jobs: TranscodeJob[],
  jobId: string,
): { jobs: TranscodeJob[]; action: 'removed-queued' | 'flagged-running' | 'not-found' } {
  const job = jobs.find((entry) => entry.id === jobId);
  if (!job || job.state === 'done' || job.state === 'cancelled') {
    return { jobs, action: 'not-found' };
  }
  return {
    jobs: jobs.map((entry) =>
      entry.id === jobId ? { ...entry, state: 'cancelled' as const } : entry,
    ),
    action: job.state === 'running' ? 'flagged-running' : 'removed-queued',
  };
}

export interface RecoveryPlan {
  restartAtSec: number;
  preserveQueue: boolean;
  notice: string;
}

/** Pipeline crash recovery: restart two seconds before the crash
 * point (decoder warm-up), keep the queue, tell the user plainly. */
export function recoveryPlan(input: {
  positionSec: number;
  queueLength: number;
  crashKind: string;
}): RecoveryPlan {
  const restartAtSec = Math.max(
    0,
    (Number.isFinite(input.positionSec) ? input.positionSec : 0) - 2,
  );
  return {
    restartAtSec,
    preserveQueue: true,
    notice: `Playback pipeline restarted after ${input.crashKind}; resuming at ${restartAtSec.toFixed(0)}s${input.queueLength > 0 ? `, queue of ${input.queueLength} kept` : ''}.`,
  };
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

/** Long-session health from timed heap samples: least-squares slope,
 * 8 h projection, leak verdict above 25 MB/h sustained growth. */
export function sessionHealth(samples: SessionSample[]): SessionHealth {
  const clean = samples
    .filter((sample) => Number.isFinite(sample.atSec) && Number.isFinite(sample.heapMb))
    .sort((a, b) => a.atSec - b.atSec);
  if (clean.length < 3 || (clean[clean.length - 1]?.atSec ?? 0) - (clean[0]?.atSec ?? 0) < 60) {
    return { slopeMbPerHour: null, projected8hMb: null, verdict: 'insufficient-samples' };
  }
  const n = clean.length;
  const meanX = clean.reduce((sum, sample) => sum + sample.atSec, 0) / n;
  const meanY = clean.reduce((sum, sample) => sum + sample.heapMb, 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (const sample of clean) {
    numerator += (sample.atSec - meanX) * (sample.heapMb - meanY);
    denominator += (sample.atSec - meanX) ** 2;
  }
  const slopeMbPerSec = denominator === 0 ? 0 : numerator / denominator;
  const slopeMbPerHour = slopeMbPerSec * 3600;
  const last = clean[clean.length - 1];
  const projected8hMb = (last?.heapMb ?? 0) + slopeMbPerHour * 8;
  return {
    slopeMbPerHour,
    projected8hMb,
    verdict: slopeMbPerHour > 25 ? 'growing' : 'stable',
  };
}

export interface TranscodeCost {
  cpuSeconds: number;
  wattHours: number;
  label: string;
}

/**
 * Battery/thermal honesty: estimated CPU-seconds and watt-hours for a
 * transcode, assumptions stated in the label (cores busy, watts per
 * core) so the number is never presented as metered truth.
 */
export function transcodeCost(input: {
  durationSec: number;
  height: number;
  realtimeFactor: number;
  cores?: number | undefined;
  wattsPerCore?: number | undefined;
}): TranscodeCost {
  const cores = Math.max(1, input.cores ?? 2);
  const wattsPerCore = input.wattsPerCore ?? 12;
  const factor = input.realtimeFactor > 0 ? input.realtimeFactor : 1;
  const wallSeconds = Math.max(0, input.durationSec) / factor;
  const cpuSeconds = wallSeconds * cores;
  const wattHours = (cpuSeconds * wattsPerCore) / 3600;
  return {
    cpuSeconds,
    wattHours,
    label: `≈${cpuSeconds.toFixed(0)} CPU-seconds, ≈${wattHours.toFixed(2)} Wh (${input.height}p at ${factor.toFixed(2)}× realtime, ${cores} cores × ${wattsPerCore} W assumed, not metered).`,
  };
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
    mechanism: 'lazy panel registry + idle prefetch; perf-budget gate',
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
