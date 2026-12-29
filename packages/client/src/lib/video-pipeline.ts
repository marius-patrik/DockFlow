/**
 * Video slice 28 (parity §31): server pipeline contracts.
 * Pure decision/cache/queue/range/watch-merge logic — the server
 * (packages/server/src/video.ts) executes, this module decides, panel and
 * procedures (auto-MCP) read the same catalogue. No DOM, no fs.
 */

export interface PipelineCatalogueEntry {
  id: string;
  title: string;
  mechanism: string;
  status: 'live' | 'partial';
}

export const VIDEO_PIPELINE_CATALOGUE: PipelineCatalogueEntry[] = [
  {
    id: 'probe-cache',
    title: 'ffprobe probing cached per file',
    mechanism: 'Cache keyed by path hash + size + mtime; size/mtime change invalidates',
    status: 'live',
  },
  {
    id: 'decision-matrix',
    title: 'Direct-play decision matrix',
    mechanism: 'Client capability probe vs container/video/audio/subtitle compatibility',
    status: 'live',
  },
  {
    id: 'remux',
    title: 'Remux to fragmented MP4/HLS',
    mechanism: 'Stream copy into HLS fMP4 when codecs are client-decodable',
    status: 'live',
  },
  {
    id: 'transcode-ladder',
    title: 'Transcode ladder adaptive HLS',
    mechanism: 'Resolution/bitrate rungs capped by source, master playlist',
    status: 'live',
  },
  {
    id: 'audio-transcode',
    title: 'Audio-only transcode path',
    mechanism: 'Video stream-copied, incompatible audio encoded to AAC',
    status: 'live',
  },
  {
    id: 'subtitle-conversion',
    title: 'Subtitle conversion to WebVTT / ASS',
    mechanism: 'Text subs to WebVTT; ASS extracted for client-side JASSUB rendering',
    status: 'live',
  },
  {
    id: 'bitmap-burn-in',
    title: 'Bitmap subtitle burn-in',
    mechanism: 'PGS/DVD/DVB bitmap subs burned in server-side; OCR-to-text is §32',
    status: 'partial',
  },
  {
    id: 'segment-cache',
    title: 'Segment cache LRU + per-account quota',
    mechanism: 'LRU eviction plan, active-session entries pinned, source change rekeys',
    status: 'live',
  },
  {
    id: 'job-queue',
    title: 'Job queue with priorities',
    mechanism: 'Probe > thumbnail > transcode > convert > record, per-account fairness',
    status: 'live',
  },
  {
    id: 'worker-caps',
    title: 'Worker isolation caps',
    mechanism: 'ffmpeg subprocess CPU/memory/time/output caps per job kind',
    status: 'live',
  },
  {
    id: 'range-serving',
    title: 'Range-request file serving',
    mechanism: 'MIME + ETag/Last-Modified, If-None-Match 304, If-Range, suffix ranges, 416',
    status: 'live',
  },
  {
    id: 'signed-urls',
    title: 'Signed expiring stream URLs',
    mechanism: 'HMAC-SHA256 token bound to account + session + expiry',
    status: 'live',
  },
  {
    id: 'watch-sync',
    title: 'Watch-position sync',
    mechanism: 'Revisioned conflict-safe merge (ADR-0027), finished flag sticky',
    status: 'live',
  },
  {
    id: 'mcp-tools',
    title: 'MCP tools auto-projected',
    mechanism: 'Every video.* tRPC procedure projects to MCP with same gates',
    status: 'live',
  },
  {
    id: 'context-bus',
    title: 'Context-bus producer',
    mechanism: 'Current media/position/selection payload sendable to Agent',
    status: 'live',
  },
];

/** Deterministic non-crypto hash for cache keys (FNV-1a 32-bit, hex). */
export function pipelineHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export interface ProbeCacheStamp {
  path: string;
  sizeBytes: number;
  mtimeMs: number;
}

export function probeCacheKey(stamp: ProbeCacheStamp): string {
  return `${pipelineHash(stamp.path)}-${stamp.sizeBytes}-${Math.round(stamp.mtimeMs)}`;
}

export function probeCacheFresh(cached: ProbeCacheStamp, current: ProbeCacheStamp): boolean {
  return (
    cached.path === current.path &&
    cached.sizeBytes === current.sizeBytes &&
    Math.round(cached.mtimeMs) === Math.round(current.mtimeMs)
  );
}

export type PipelineDecisionKind = 'direct' | 'remux' | 'audio-transcode' | 'transcode' | 'burn-in';

export interface PipelineCompatibility {
  container: boolean;
  video: boolean;
  audio: boolean;
  burnSubtitle: boolean;
  filters: boolean;
}

export function decidePipelineKind(compat: PipelineCompatibility): {
  kind: PipelineDecisionKind;
  reason: string;
} {
  if (compat.burnSubtitle)
    return {
      kind: 'burn-in',
      reason: 'Bitmap subtitle burned in server-side; ABR ladder applies.',
    };
  if (compat.filters)
    return { kind: 'transcode', reason: 'Filters requested; server filter chain + ABR ladder.' };
  if (compat.container && compat.video && compat.audio)
    return { kind: 'direct', reason: 'Container and codecs client-decodable; Range-served file.' };
  if (compat.video && compat.audio)
    return {
      kind: 'remux',
      reason: 'Codecs decodable, container is not; stream-copy to HLS fMP4.',
    };
  if (compat.video)
    return {
      kind: 'audio-transcode',
      reason: 'Video decodable, audio is not; copy video, encode AAC.',
    };
  return {
    kind: 'transcode',
    reason: 'Video codec not client-decodable; encode H.264/AAC ladder.',
  };
}

export interface SegmentCacheEntry {
  key: string;
  accountId: string;
  sizeBytes: number;
  lastUsedMs: number;
  pinned: boolean;
}

export function segmentCacheEviction(
  entries: SegmentCacheEntry[],
  quotaBytes: number,
): { evict: string[]; keptBytes: number; pinnedBytes: number; overQuotaByPinned: boolean } {
  const clean = entries.filter((e) => Number.isFinite(e.sizeBytes) && e.sizeBytes >= 0);
  const pinnedBytes = clean.filter((e) => e.pinned).reduce((sum, e) => sum + e.sizeBytes, 0);
  let keptBytes = clean.reduce((sum, e) => sum + e.sizeBytes, 0);
  const evict: string[] = [];
  const candidates = clean
    .filter((e) => !e.pinned)
    .sort((a, b) => a.lastUsedMs - b.lastUsedMs || a.key.localeCompare(b.key));
  for (const entry of candidates) {
    if (keptBytes <= quotaBytes) break;
    evict.push(entry.key);
    keptBytes -= entry.sizeBytes;
  }
  return { evict, keptBytes, pinnedBytes, overQuotaByPinned: pinnedBytes > quotaBytes };
}

export type PipelineJobKind = 'probe' | 'thumbnail' | 'transcode' | 'convert' | 'record';

export const PIPELINE_JOB_PRIORITY: Record<PipelineJobKind, number> = {
  probe: 0,
  thumbnail: 1,
  transcode: 2,
  convert: 3,
  record: 4,
};

export interface PipelineJob {
  id: string;
  kind: PipelineJobKind;
  accountId: string;
  queuedAtMs: number;
}

/** Priority first, then per-account round-robin fairness, FIFO inside. */
export function orderPipelineJobs(jobs: PipelineJob[]): PipelineJob[] {
  const sorted = [...jobs].sort(
    (a, b) =>
      PIPELINE_JOB_PRIORITY[a.kind] - PIPELINE_JOB_PRIORITY[b.kind] ||
      a.queuedAtMs - b.queuedAtMs ||
      a.id.localeCompare(b.id),
  );
  const ordered: PipelineJob[] = [];
  let remaining = sorted;
  while (remaining.length > 0) {
    const bestPriority = PIPELINE_JOB_PRIORITY[remaining[0]!.kind];
    const tier = remaining.filter((j) => PIPELINE_JOB_PRIORITY[j.kind] === bestPriority);
    const accounts = [...new Set(tier.map((j) => j.accountId))];
    const picked: PipelineJob[] = [];
    const queues = new Map(accounts.map((a) => [a, tier.filter((j) => j.accountId === a)]));
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const account of accounts) {
        const next = queues.get(account)!.shift();
        if (next) {
          picked.push(next);
          progressed = true;
        }
      }
    }
    ordered.push(...picked);
    remaining = remaining.filter((j) => PIPELINE_JOB_PRIORITY[j.kind] !== bestPriority);
  }
  return ordered;
}

export interface WorkerCaps {
  kind: PipelineJobKind;
  cpuThreads: number;
  memoryBytes: number;
  wallTimeMs: number;
  outputBytes: number;
}

const GIB = 1024 * 1024 * 1024;
export const VIDEO_WORKER_CAPS: WorkerCaps[] = [
  {
    kind: 'probe',
    cpuThreads: 1,
    memoryBytes: GIB / 2,
    wallTimeMs: 30_000,
    outputBytes: 16 * 1024 * 1024,
  },
  {
    kind: 'thumbnail',
    cpuThreads: 2,
    memoryBytes: GIB,
    wallTimeMs: 120_000,
    outputBytes: 512 * 1024 * 1024,
  },
  {
    kind: 'transcode',
    cpuThreads: 4,
    memoryBytes: 2 * GIB,
    wallTimeMs: 6 * 3600_000,
    outputBytes: 64 * GIB,
  },
  {
    kind: 'convert',
    cpuThreads: 4,
    memoryBytes: 2 * GIB,
    wallTimeMs: 6 * 3600_000,
    outputBytes: 64 * GIB,
  },
  {
    kind: 'record',
    cpuThreads: 2,
    memoryBytes: GIB,
    wallTimeMs: 12 * 3600_000,
    outputBytes: 128 * GIB,
  },
];

export function etagFor(sizeBytes: number, mtimeMs: number): string {
  return `"${sizeBytes.toString(16)}-${Math.round(mtimeMs).toString(16)}"`;
}

export interface RangeResolution {
  status: 200 | 206 | 304 | 416;
  start: number;
  end: number;
  etag: string;
}

export function resolveRangeRequest(input: {
  sizeBytes: number;
  mtimeMs: number;
  range?: string | null;
  ifRange?: string | null;
  ifNoneMatch?: string | null;
}): RangeResolution {
  const size = Math.max(0, Math.floor(input.sizeBytes));
  const etag = etagFor(size, input.mtimeMs);
  const full: RangeResolution = { status: 200, start: 0, end: Math.max(0, size - 1), etag };
  if (input.ifNoneMatch && (input.ifNoneMatch.trim() === etag || input.ifNoneMatch.trim() === '*'))
    return { status: 304, start: 0, end: 0, etag };
  if (!input.range) return full;
  if (input.ifRange && input.ifRange.trim() !== etag) return full;
  const match = /^bytes=(\d*)-(\d*)$/.exec(input.range.trim());
  if (!match || (match[1] === '' && match[2] === '')) return full;
  if (size === 0) return { status: 416, start: 0, end: 0, etag };
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return { status: 416, start: 0, end: 0, etag };
    return { status: 206, start: Math.max(0, size - suffix), end: size - 1, etag };
  }
  const start = Number(match[1]);
  if (!Number.isFinite(start) || start >= size) return { status: 416, start: 0, end: 0, etag };
  const requestedEnd = match[2] === '' ? size - 1 : Number(match[2]);
  if (!Number.isFinite(requestedEnd) || requestedEnd < start)
    return { status: 416, start: 0, end: 0, etag };
  return { status: 206, start, end: Math.min(requestedEnd, size - 1), etag };
}

export interface WatchPosition {
  mediaId: string;
  positionSec: number;
  durationSec: number | null;
  revision: number;
  updatedAtMs: number;
  finished: boolean;
}

export function mergeWatchPosition(a: WatchPosition, b: WatchPosition): WatchPosition {
  const winner =
    a.revision !== b.revision
      ? a.revision > b.revision
        ? a
        : b
      : a.updatedAtMs >= b.updatedAtMs
        ? a
        : b;
  const durationSec = winner.durationSec ?? a.durationSec ?? b.durationSec;
  const positionSec = Math.max(
    0,
    durationSec !== null ? Math.min(winner.positionSec, durationSec) : winner.positionSec,
  );
  return {
    mediaId: winner.mediaId,
    positionSec,
    durationSec,
    revision: Math.max(a.revision, b.revision),
    updatedAtMs: Math.max(a.updatedAtMs, b.updatedAtMs),
    finished: a.finished || b.finished,
  };
}

export function videoContextPayload(input: {
  title: string;
  path?: string | null;
  positionSec: number;
  durationSec?: number | null;
  pipeline?: string | null;
  selection?: string | null;
}): {
  kind: 'video';
  title: string;
  text: string;
  positionSec: number;
  durationSec: number | null;
} {
  const positionSec = Math.max(0, Number.isFinite(input.positionSec) ? input.positionSec : 0);
  const durationSec =
    input.durationSec !== null &&
    input.durationSec !== undefined &&
    Number.isFinite(input.durationSec)
      ? input.durationSec
      : null;
  const lines = [
    `Video: ${input.title}`,
    input.path ? `Path: ${input.path}` : null,
    `Position: ${Math.round(positionSec)}s${durationSec !== null ? ` / ${Math.round(durationSec)}s` : ''}`,
    input.pipeline ? `Pipeline: ${input.pipeline}` : null,
    input.selection ? `Selection: ${input.selection}` : null,
  ].filter((line): line is string => line !== null);
  return { kind: 'video', title: input.title, text: lines.join('\n'), positionSec, durationSec };
}
