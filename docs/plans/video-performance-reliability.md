# Video Performance & Reliability — Contract (parity §29, slice 26)

Status: implemented (slice 26; parity counts in `docs/parity/video.md`).

## Goal

§29 budgets become measured verdicts, not aspirations: startup/seek
samples are assessed against the stated budgets with percentiles, the
4K ladder fallback is an explicit decision from a measured realtime
factor, cache/job memory caps are data with an LRU eviction plan,
simultaneous transcodes queue fairly per account with cancel, pipeline
crashes restart at position with a user-visible notice, long-session
growth is projected from samples, and transcode cost (CPU-seconds,
watt-hours) is surfaced honestly in the job UI.

## Pure engine (`src/lib/video-performance.ts`)

- `VIDEO_PERFORMANCE_BUDGETS` — direct start <500 ms, remux <1 s,
  transcode first segment <3 s, seek <300 ms, as data.
- `assessSamples(kind, samplesMs)` — count/p50/p95/max + verdict
  (`within-budget` only when p95 meets budget; `no-samples` honest).
- `ladderFallback({sourceHeight, codec, realtimeFactor})` — 4K HEVC
  keeps native rung only at realtime factor ≥1; below that caps at
  1080p/720p/480p with the reason stated (honest quality ladder).
- `VIDEO_MEMORY_CAPS` (segment cache, storyboard cache, encoder
  slots, sessions/account) + `cacheEvictionPlan(entries, capBytes)`
  LRU-oldest-first, never evicting pinned/active entries.
- `fairQueueOrder(jobs, slots)` — round-robin across accounts so one
  account cannot starve others; `cancelJob` removes queued, flags
  running for cooperative cancel.
- `recoveryPlan({positionSec, queueLength, crashKind})` — restart at
  max(0, position−2 s), queue preserved, notice text for the panel.
- `sessionHealth(samples)` — heap growth slope (MB/h) from timed
  samples, 8 h projection, leak verdict above threshold.
- `transcodeCost({durationSec, height, realtimeFactor, cores})` —
  CPU-seconds + watt-hours estimate with the assumptions stated.
- `VIDEO_PERFORMANCE_CATALOGUE` — the ten §29 lines as data.

## Server (`src/server/video-performance.ts`, auto-MCP)

- `video.performanceStatus` — budgets, caps, catalogue, live
  segment/storyboard cache usage (bounded directory walk), encoder
  slot count.
- `video.performanceAssess` — samples per kind → budget verdicts.
- `video.ladderFallback`, `video.transcodeQueuePlan`,
  `video.recoveryPlan`, `video.sessionHealth`,
  `video.transcodeCost` — engine decisions as tools.

## Panel

- Sidebar `VideoPerformanceSection`: budget table, live cache usage
  vs caps, sample assessment (paste ms values per kind), ladder
  fallback readout for 4K HEVC at a chosen realtime factor, cost
  estimate for the current file duration. EN/CS/SK.

## Verification

Unit tests (`tests/unit/video-performance.test.ts`): percentile
verdicts, ladder matrix, eviction order/pinned, fair queue, recovery
position, leak slope, cost maths, catalogue covers §29.
`scripts/video-smoke.ts`: procedure presence + engine checks.
Measured-on-tailnet / 8 h soak claims stay annotated partial in the
parity file until actually measured; the mechanism + harness land here.
