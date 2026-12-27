# Video slice 28 — Server pipeline (parity §31)

Contract, 2026-12-27. Implemented slice 28: parity 289 checked / 185 open. No new dependencies, no profile special cases.
Stacked on slice 27 (§30 hard limits, 275 checked / 199 open).

## Audit finding

Slice 1 already implements most of §31 in `src/server/video.ts`
(ffprobe, direct/remux/audio-transcode/transcode/burn-in decision,
HLS fMP4 segment cache, ABR ladder, WebVTT + ASS extraction,
bitmap-subtitle burn-in, Range serving, auto-MCP) but the boxes
were never flipped and several pieces are missing or unexposed:

- ffprobe results are not cached (every open re-probes).
- Range serving has no ETag / conditional-request handling.
- No decision-matrix, job-queue, worker-cap or cache-quota surface
  is exposed as data/procedures; signed expiring stream URLs,
  revisioned watch-position merge and a context-bus payload builder
  do not exist as reusable contracts.

## Build

1. Pure engine `src/lib/video-pipeline.ts`:
   - `VIDEO_PIPELINE_CATALOGUE`: the 15 §31 capabilities as data
     (id, title, mechanism, status) — panel, procedures, tests.
   - `probeCacheKey(path,size,mtimeMs)` + `probeCacheFresh`:
     hash + size + mtime invalidation contract.
   - `decidePipelineKind(caps)`: direct/remux/audio-transcode/
     transcode/burn-in decision matrix over container/video/audio/
     subtitle compatibility (mirrors server `decidePipeline`).
   - `segmentCacheEviction(entries, quotaBytes, nowMs)`: LRU
     eviction plan, pinned (active session) entries never evicted,
     per-account quota stated when pinned alone exceeds it.
   - `orderPipelineJobs(jobs)`: probe > thumbnail > transcode >
     convert > record priority, FIFO within priority, per-account
     round-robin fairness.
   - `VIDEO_WORKER_CAPS`: ffmpeg subprocess caps as data (CPU
     threads, memory, wall time, output size per job kind).
   - `resolveRangeRequest(size, range, ifRange, etag)` +
     `etagFor(size,mtimeMs)`: 200/206/304/416 resolution incl.
     suffix ranges and If-Range mismatch → full body.
   - `mergeWatchPosition(local, remote)`: revisioned,
     conflict-safe merge (higher revision wins; tie → later
     updatedAt; finished flag sticky; position clamped).
   - `videoContextPayload(...)`: context-bus payload (media,
     position, duration, selection) sendable to Chat.
2. Server `src/server/video-pipeline.ts` (auto-MCP):
   `pipelineCatalogue`, `pipelineDecide`, `pipelineJobsPlan`,
   `pipelineCachePlan`, `pipelineRangeResolve`,
   `pipelineWatchMerge`, `pipelineContextPayload`,
   `pipelineSignedUrl` (HMAC-SHA256 token bound to account +
   session + expiry, secret from env or per-process random) and
   `pipelineSignedVerify` (timing-safe, expiry + account check).
3. Wire real behaviour in `src/server/video.ts`:
   - `probeFile` caches per path+size+mtime (hash key), invalidates
     on size/mtime change; bounded cache size.
   - Direct-stream handler sends ETag + Last-Modified, honours
     If-None-Match (304) and If-Range (mismatch → 200 full).
4. Panel: **Server pipeline** sidebar section — catalogue readout,
   decision-matrix demo inputs (container/video/audio compatible
   toggles → verdict), worker caps, cache quota readout.
   EN/CS/SK `video.pipeline.*`.
5. Docs same-change: parity §31 flips with honest partials
   (PGS OCR remains §32; signed URLs minted/verified via API,
   session URLs remain the playback path), PRD, what's-new,
   changelog, TODO.

## Verification

Unit tests for the engine (decision matrix, cache key/freshness,
eviction/pinned/quota, job ordering/fairness, range/conditional
matrix, watch merge conflicts, context payload), smoke checks
(procedure presence + signed-url round-trip via engine-level HMAC
in server module export), Biome error-level clean, bun-build panel
+ server. Full tsc/headless under parallel load: standing caveat.
