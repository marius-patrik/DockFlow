# Blender Performance & Large Scenes — slice 39 (§21)

Compound boxes in `.agents/notes/parity/blender.md` §21 stay unchecked until
every clause is verified end-to-end (standing convention); §21 lines
are annotated with what this slice lands. No new dependencies: scene
statistics, instancing analysis, simplify/streaming/LOD plans,
dependency-graph tagging, undo budgeting, the job queue, texture
cache accounting, deterministic hashing and presence/conflict
resolution are hand-written pure TypeScript, shared client/server,
mutated server-side. No profile special cases.

## Model (`document.performance`, optional, old scenes valid)

- Frame budget: target fps + reference triangle count (1M default).
- Simplify: enabled, viewport/render subdivision level caps, texture
  size limit, child-particle ratio, AO/volume steps, camera-frustum
  culling toggle.
- Streaming: chunk size, compression (`none|gzip|brotli`), LOD
  enabled + distance thresholds + proxy ratio.
- Dependency graph: parallel evaluation toggle + worker count.
- Undo: step limit, memory budget (MB), delta-undo toggle, recorded
  steps (label, kind, delta vs snapshot bytes).
- Jobs: max concurrent + queue of simulation/render/bake jobs
  (priority, status, progress, resumable).
- Save: background save + autosave interval. Load: progressive,
  placeholder bounds, objects per batch.
- Texture cache: budget (MB), eviction (`lru|lfu`), last-used and
  use-count ledgers per image.
- Renderer: path (`auto|webgpu|webgl2`), panel lazy-load + chunk
  budget. Collaboration: presence, remote selection, conflict
  strategy, presence entries (actor, colour, selection).

## Engine (`src/lib/blender/performance.ts`)

- `normalizePerformance(document)` junk-tolerant, clamps every
  number, repairs enums, dedupes job/presence ids, caps lists.
- `sceneStatistics(document)`: objects/visible, vertices, faces,
  fan triangles (real mesh data; primitive estimates), geometry
  bytes, texture bytes (RGBA + mip chain), instance groups keyed by
  shared mesh signature / primitive / asset — naive vs instanced
  draw calls, instances per group (100k-instance scenes collapse to
  one draw call per group).
- `frameBudgetEstimate`: triangles after simplify subdivision caps,
  draw calls after instancing (+ frustum-cull factor), documented
  per-triangle/per-draw-call cost model → estimated frame ms, fps,
  within-budget verdict against the target.
- `simplifyPlan`: effective subdivision levels, per-image texture
  size after the limit, child-particle counts scaled by ratio.
- `streamingPlan`: per-object evaluated-geometry chunks (bytes,
  compressed estimate, chunk count), LOD proxy bytes per distance
  band, totals. `progressiveLoadPlan`: visible-first batches with
  placeholder bounds and cumulative bytes.
- `depsgraphPlan(document, changedIds, kind)`: tagged updates —
  transform-only edits skip geometry re-evaluation; dependents via
  parent links; parallel batches by topological level capped at
  worker count (serial when parallel evaluation is off).
- Undo budgeting: recorded steps priced at delta or snapshot bytes,
  eviction oldest-first over step limit / memory budget, readout of
  used vs budget and saved-vs-snapshot bytes.
- Job scheduler: queue ordered by priority then age; next runnable
  jobs respect max-concurrent; cancel/pause/resume/advance.
- `textureCachePlan`: per-image bytes after simplify limit + mips,
  resident set under budget, eviction order by LRU/LFU ledger.
- `deterministicHash(document)`: stable serialisation of evaluated
  summary (objects sorted by id, rounded transforms, mesh counts,
  simplify settings) → FNV-1a + cyrb53 hex; same state, same hash.
- Renderer feature matrix (WebGPU vs WebGL2) as catalogue data;
  resolved path honours `auto` → WebGPU when available flag set.
- Collaboration: presence join/leave/select; `resolveConflict`
  deterministic last-writer with actor-id tiebreak.

## Procedures (auto-MCP)

`blender.performance` (state + catalogue),
`blender.performanceEvaluate` (statistics, frame budget, simplify,
streaming, load, depsgraph, undo, jobs, texture cache, hash,
renderer matrix, presence),
`blender.performanceOperator` (update setting, enqueue/cancel/
pause/resume/advance/prioritise job, record/clear undo step, touch
texture, presence join/leave/select, reset).

## Panel

Performance sidebar section: statistics + frame-budget readout,
simplify/streaming/renderer/collaboration controls, job queue with
enqueue/cancel/resume, undo budget readout, deterministic hash.
EN/CS/SK strings under `blenderPerformance`. No secondary panel
header; the section sits in the existing sidebar scroll.

## Honest partials

Real 60 fps measurement on Patrik's Mac, GPU instanced rendering,
actual socket streaming, worker-thread evaluation, background file
writes and live multi-client sync remain viewport/server-runtime
work; statistics, plans, tagging, budgeting, scheduling, hashing
and conflict resolution are real over scene data.
