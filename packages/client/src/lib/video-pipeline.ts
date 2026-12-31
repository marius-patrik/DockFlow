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

export interface ProbeCacheStamp {
  path: string;
  sizeBytes: number;
  mtimeMs: number;
}

export type PipelineDecisionKind = 'direct' | 'remux' | 'audio-transcode' | 'transcode' | 'burn-in';

export interface PipelineCompatibility {
  container: boolean;
  video: boolean;
  audio: boolean;
  burnSubtitle: boolean;
  filters: boolean;
}

export interface SegmentCacheEntry {
  key: string;
  accountId: string;
  sizeBytes: number;
  lastUsedMs: number;
  pinned: boolean;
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

export interface RangeResolution {
  status: 200 | 206 | 304 | 416;
  start: number;
  end: number;
  etag: string;
}

export interface WatchPosition {
  mediaId: string;
  positionSec: number;
  durationSec: number | null;
  revision: number;
  updatedAtMs: number;
  finished: boolean;
}
