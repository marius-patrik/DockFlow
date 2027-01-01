---
title: Performance
canonical: .agents/skills/performance.md
self-maintaining: true
---

# Performance

Performance is an architectural property, not a finishing step. Data
flow, state placement, rendering boundaries, and where work runs are
chosen from the beginning so that the fast path is the natural path.
Optimising afterwards can only fix what the structure still allows;
it cannot undo a design that re-renders the whole app on a keystroke,
loads every panel at startup, keeps every opened document in memory
forever, or fetches unbounded data. Every feature is therefore
designed against the rules below first, and measured afterwards to
verify the design worked. Numbers confirm the design; they do not
substitute for it.

## Rendering — only what changed, only what is visible

A change re-renders the smallest subtree that actually depends on
it, and nothing outside the viewport exists in the DOM.

- State lives at the lowest component that owns all its readers,
  never higher for easy access. State height is blast radius: a
  leaf's state re-renders a leaf, root state re-renders the app.
- Fast-changing values — pointer position, scroll, typing, playback
  time, progress — never live in a store or context that many
  components subscribe to. They stay local, in a ref, or in a
  fine-grained subscription only the interested component reads.
- Contexts and stores are split by update frequency and read through
  selectors, so a consumer re-renders only when the slice it reads
  changes.
- Long or unbounded collections are virtualized: only visible rows
  mount, with a small overscan, so DOM size stays constant regardless
  of data size. This covers lists, trees, tables, logs, grids, and
  file explorers alike.
- Hidden panels and inactive tabs do no rendering work. They unmount,
  suspend, or freeze, and resume from preserved state rather than
  running invisibly.
- Expensive subtrees are structurally isolated from frequent updates
  — passed as children, memoised where profiling proves it, or moved
  behind a boundary that does not re-render with their parent.
- Layout is read in batches and written in batches, never
  interleaved. Reading geometry after a style write forces
  synchronous layout; doing it in a loop is layout thrashing.
- Animation uses compositor properties such as `transform` and
  `opacity`, so it runs off the main thread. Animating geometry such
  as `width`, `top`, or `margin` re-runs layout every frame.
- Canvas, WebGL, and other draw loops that would hold the main
  thread move to a worker, for example through `OffscreenCanvas`.
  The main thread's job is input and composition, not pixels.
- Space is reserved before content arrives, so loading never shifts
  what the user is already looking at or about to click.
- Selectors, filters, sorting, and other derived data are computed
  once per input change and shared, not recomputed independently by
  every component that displays them.

## Interaction — input never waits on work

The main thread is shared by input, JavaScript, style, layout, and
paint, and it runs one task to completion. Anything standing between
an input and the next frame is felt directly as sluggishness.

- Event handlers do only what must be visible in the next frame,
  then yield. Persistence, derived computation, and notifications run
  after paint, in chunks, or elsewhere.
- No single task blocks input. Work longer than roughly a frame is
  split and yielded between pieces, and heavy computation — parsing,
  diffing, sorting large data, image or document processing — runs
  in a worker or on the server, never synchronously in a handler.
- Continuous input is coalesced, not processed per event. Pointer,
  scroll, resize, and typing update local state immediately and
  commit once — on release, on settle, or on a debounce — instead of
  writing through the store or the server on every event.
- Urgent and non-urgent updates are separated. Typing, caret, and
  drag feedback render immediately; the expensive consequence, such
  as filtering, searching, or re-laying-out a large view, is deferred
  or marked as a transition so the next keystroke can interrupt it
  instead of waiting behind it.
- Stale work is cancelled, not completed. Superseded searches,
  fetches, and renders are aborted when newer input replaces them.
- Feedback is immediate even when the result is not. Optimistic
  updates and local echo show the user's action at once, with the
  server confirming behind it, rather than the interface waiting on a
  round trip.
- Keyboard and pointer paths are first-class performance paths.
  Opening, switching, searching, and commanding must not wait on
  unrelated panels, plugins, or background synchronisation.
- Focus, selection, scroll position, and caret state are preserved
  across updates. Restoring them after a re-render is both a
  correctness and a perceived-performance requirement.

## Loading and startup — nothing loads before it is needed, nothing needed loads late

Startup cost is decided by what the architecture forces into the
first load; everything else is a scheduling decision.

- Code is split at panel and feature boundaries. Opening the app
  loads the shell and the restored workspace, not every editor,
  viewer, and tool it contains. Heavy components load on first use.
- Data follows the same rule. A panel fetches what it shows, when it
  shows it. Restoring a session restores layout and identity first
  and fills content in, rather than blocking first paint on every
  open document.
- Likely-next work is prefetched on intent — hover, focus, tab
  preview, command palette highlight — so the common path feels
  instant without paying to load everything up front.
- Independent requests start in parallel. A waterfall, where each
  request waits for the previous one although it did not need its
  result, is a defect.
- Assets are sized and formatted for their display size. Fonts and
  images do not block or shift layout, and immutable hashed assets
  are cached permanently so repeat loads fetch almost nothing.
- Loading states are part of the design: skeleton or preserved
  previous content in the final geometry, never a blank panel or a
  spinner that collapses the layout.
- Startup work is inventoried and justified. Migrations, indexing,
  plugin discovery, synchronisation, and cleanup do not block first
  interaction unless the user cannot safely proceed without them.
- Restored state is bounded and validated lazily. A large or stale
  workspace must not make startup proportional to everything the user
  has ever opened.

## Bundle — shipped code is a cost paid before anything runs

Every byte shipped to the client is downloaded, parsed, compiled, and
held in memory, including code the user may never run. Dependencies
are therefore architectural decisions, not conveniences.

- The initial bundle contains only what the shell and first
  interaction need. Editors, viewers, charts, maps, document
  engines, and other heavy features are separate chunks loaded on
  use.
- Bundle composition is measured continuously and reported (initial
  load and each lazy feature). There are no bundle budgets
  (.agents/AGENTS.md § Autonomy & gates: arbitrary-number gates do
  not exist — measure and report, do the best); the gated
  architectural zero is that heavy editors stay in async chunks,
  never the initial bundle. A size increase is reviewed like a
  behaviour change, with the reason recorded.
- Tree-shaking must actually work: ESM imports, no side-effectful
  barrel imports that drag in whole libraries, and no importing a
  large package for one small helper when a direct import or a small
  local implementation is cheaper.
- Duplicate dependencies and duplicate versions of the same library
  are defects. One canonical copy ships.
- A dependency is judged by shipped size, parse cost, transitive
  dependencies, and maintenance, not only by API convenience. The
  standard library and existing project utilities are checked first.
- Server-only code never enters the client bundle, and client-only
  code never bloats the server. Import boundaries are enforced
  mechanically, not by convention.
- CSS follows the same rules as JavaScript: split by feature where
  the tooling allows, no global stylesheet that grows with every
  panel, and no unused framework payload.
- Icons, fonts, and images are shipped as individual assets or
  subsets, never as whole packs. Only the glyphs, weights, and sizes
  actually used are delivered.
- Compression is assumed but never used to excuse size. Size is
  reported as compressed transfer size and uncompressed parse size,
  because the browser pays both.
- Source maps, debug tooling, test fixtures, and development-only
  code never ship in production bundles.

## Assets and media — bytes are decoded, not just downloaded

Images, audio, video, fonts, and documents cost network, memory,
decode time, and GPU resources. Their handling is designed, not
incidental.

- Media is served at the size and quality it is displayed at, in
  modern formats, with responsive variants. A thumbnail never
  downloads the original.
- Large media streams or loads progressively; it is never fully
  buffered before first display or playback unless the format
  requires it.
- Decoding happens off the interaction path where possible, and
  decoded bitmaps, textures, and buffers are released when the panel
  closes or the asset leaves the viewport.
- Previews, thumbnails, waveforms, and other derived assets are
  generated once, cached, and reused, not regenerated on every view.
- Uploads and downloads report progress, support cancellation, and
  resume or chunk where size makes restart expensive.
- Fonts are subset, preloaded only when critical, and displayed with
  a fallback strategy that does not shift layout.

## Memory — everything retained has an owner and an exit

Memory growth is a performance defect even when nothing visibly slows
down yet: it lengthens garbage collection, pressures the device, and
eventually crashes the tab or the server. A long session must not be
slower than a fresh one.

- Every cache, store, registry, and history is bounded, with an
  eviction rule. An unbounded cache is a leak with good intentions.
- Everything registered is unregistered: event listeners,
  subscriptions, timers, observers, workers, object URLs, media
  streams, and sockets are released by the same owner that created
  them, on the same lifecycle boundary.
- Closed panels, documents, and workspaces release their state, DOM,
  decoded assets, and subscriptions. Preserved state for reopening is
  the minimum needed to restore, not the whole live object graph.
- Undo history, logs, search indexes, and recent-items lists have
  explicit limits sized for the feature, not for the session length.
- Large data is not copied casually. Transformations over big arrays,
  documents, or buffers prefer views, streaming, structural sharing,
  or in-place work where ownership allows, and copies are justified.
- Allocation churn on hot paths is treated as a cost: per-frame and
  per-keystroke code does not allocate large temporary structures
  that the garbage collector must then reclaim.
- Detached DOM, retained closures over large objects, and
  module-level registries keyed by entities that no longer exist are
  leak patterns and are reviewed as such.
- Server memory follows the same rules: request state is freed with
  the request, queues and buffers are bounded, and large payloads
  stream instead of being held whole.
- Memory is verified with soak behaviour, not only snapshots:
  repeated open/close, navigation, and editing cycles return to a
  stable baseline.

## Network — round trips are the scarcest resource

Bandwidth is usually plentiful; latency is not. The architecture
therefore minimises trips, overlaps the ones that remain, and never
makes the user wait for data the interface already has.

- Requests that can run in parallel do. Sequential awaits in client
  or server code are justified by a real data dependency, not by
  writing order.
- Related data needed together is fetched together, through one
  shaped request or a batched endpoint, not through a request per
  item. The client-side N+1 is the same defect as the database one.
- Duplicate in-flight requests are coalesced, and identical data is
  fetched once and shared through the cache rather than per
  component.
- Payloads carry only what the view needs, are compressed where size
  justifies it, and use conditional requests, validators, and cache
  headers so unchanged data costs a header exchange, not a body.
- Connections are reused and kept warm: HTTP/2 or HTTP/3
  multiplexing, keep-alive, and preconnection to known origins. No
  feature opens its own connection strategy.
- Static and immutable assets are cached aggressively at the browser
  and, where deployment allows, at the edge. Dynamic responses
  declare their freshness explicitly; nothing is cacheable or
  uncacheable by accident.
- Every request has a timeout, cancellation when superseded or
  abandoned, and bounded retries with backoff and jitter only where
  retrying is safe. A retry storm is worse than the original
  failure.
- Mutations are idempotent or carry idempotency keys, so retries,
  double-clicks, and reconnects cannot duplicate work or data.
- Prefetching is based on intent and bounded. Speculative work never
  competes with work the user is actively waiting for, and it is
  cancelled when intent changes.
- Realtime channels batch and coalesce updates, send deltas rather
  than whole state, heartbeat cheaply, and reconnect with backoff and
  resynchronisation instead of replaying everything.
- Offline and degraded-network behaviour is designed: queued
  mutations, visible sync state, and conflict handling, rather than
  spinners and lost work.
- Large transfers stream with progress and cancellation. Nothing
  loads an unbounded response into memory to display the first part
  of it.

## Data — bounded, batched, cached with an owner

Every data path is designed for the largest realistic dataset, not
the demo one.

- Every list is bounded: cursor or keyset pagination with a
  server-enforced maximum, never an unbounded fetch. Offset
  pagination is not used where depth or concurrent inserts make it
  slow or incorrect.
- No N+1 anywhere. A collection and its related data load in a
  constant number of queries — joins, `IN` batches, or a dataloader —
  on the client and the server alike. A loop containing an awaited
  fetch or query is a defect until proven batched.
- Payloads carry only what the view needs. List views get slim
  projections, detail loads on open, and large blobs stream or link
  rather than embedding in JSON.
- Queries are indexed for the access patterns the interface actually
  uses, including account scoping and the sort order of every
  paginated list, with a unique tiebreaker so pages never skip or
  repeat rows.
- Caching is deliberate: every cache has an owner, a freshness rule,
  and an invalidation path on write. Stale-while-revalidate serves
  the last known data instantly and refreshes behind it. A cache
  without an invalidation story is not added, and a slow query is
  fixed before it is cached.
- Cache stampedes are prevented: when a hot entry expires, one
  recomputation serves the waiters instead of every request
  recomputing at once.
- Writes are batched and idempotent where retries are possible, so
  autosave, sync, and bulk edits do not become a request per
  keystroke or duplicate rows on retry.
- Search, filtering, and aggregation happen where the index is, not
  by shipping the dataset to the client. Client-side search is for
  data already local and bounded.
- Data models avoid shapes that force expensive reads:
  denormalisation, materialised views, or maintained counters are
  used where the read pattern justifies them, with the write cost
  stated.
- Migrations and backfills run in bounded batches, off the request
  path, without locking hot tables or blocking deployment.

## Server — compute is placed, bounded, and observable

The server is part of the interface's latency. Its work is designed
with the same discipline as the client's, plus the discipline of
shared capacity: one user's expensive request must not become every
user's slowdown.

- Request handlers do bounded work. Anything heavy, slow, or
  retryable — indexing, conversion, export, analysis, mail, media
  processing — runs as a job with progress, not inside the request
  the user is waiting on.
- I/O is asynchronous and non-blocking. A handler never holds a
  thread, connection, or transaction while waiting on another
  service.
- Connection pools for databases and downstream services are sized
  from measured capacity, with acquire timeouts. Pool exhaustion
  queues briefly and then fails visibly; it never waits forever or
  opens unbounded connections.
- Every downstream call has a timeout, and failures are contained
  with circuit breaking or fallback where a dependency's slowness
  would otherwise cascade.
- Concurrency is limited per user, per account, and globally for
  expensive operations. Queues are bounded with backpressure: when
  the system is saturated it sheds or defers load deliberately
  instead of collapsing under it.
- Algorithmic complexity is reviewed like correctness. Quadratic
  behaviour over user-sized data, repeated scans, and work
  proportional to total history instead of the change are defects, on
  the server and the client alike.
- Serialisation, validation, and transformation costs are part of
  the design. Hot paths avoid repeated parsing, deep copying, and
  schema work that can be compiled or cached once.
- File and blob handling streams. Uploads, downloads, exports, and
  imports never require holding the whole object in memory.
- Hot data and hot code paths are identified by measurement. Caching,
  indexing, precomputation, and read replicas are applied to measured
  hotspots, in that order of cost, not speculatively.
- Background jobs are idempotent, resumable or safely restartable,
  and observable, with dead-letter handling. A stuck job must not
  silently consume capacity.
- Multi-tenancy is a performance boundary as well as a security one:
  quotas, rate limits, and query scoping prevent one account's data
  or traffic from degrading another's.
- Cold starts, deploys, and restarts are part of performance: caches
  warm deliberately, connections re-establish without thundering
  herds, and in-flight work drains instead of dropping.

## Realtime and synchronisation — deltas, not snapshots

- Live updates send the smallest change that describes what
  happened. Broadcasting whole documents, lists, or workspace state
  on every edit does not scale with either data or collaborators.
- High-frequency updates are coalesced to the rate consumers can
  use. Presence, cursors, and progress do not need every intermediate
  value delivered.
- Clients apply updates incrementally and reconcile against a version
  or sequence, so missed messages trigger a bounded resync, not a
  full reload.
- Conflict resolution is designed with the data model, so
  synchronisation cost stays proportional to the edits, not to the
  document.
- Subscriptions are scoped to what is on screen and torn down when it
  leaves. A client never receives updates for panels it does not have
  open.

## Degradation — slow is designed, not discovered

- Every feature has a defined behaviour under load, latency, and
  partial failure: stale data with a visible state, reduced fidelity,
  queued work, or a clear error. Hanging is not a behaviour.
- Non-essential work — analytics, prefetching, indexing, thumbnails,
  recommendations — yields first under pressure and never competes
  with interaction.
- Timeouts are shorter than the user's patience and longer than the
  healthy path, and they are set per operation from measurement, not
  copied from defaults.
- Load is shed at the edge where possible: rate limits and quotas
  reject excess cheaply before it consumes database or compute
  capacity.

## Verification — measurement checks the design

Design rules above are the requirement; measurement is the check.

- Interaction latency, frame time during drag, scroll, and
  animation, startup to interactive, panel-open time, and search
  latency are measured on realistic data sizes before landing.
- Server endpoints are judged on tail latency, not averages: p95 and
  p99 per endpoint, broken down into database, downstream, queueing,
  and compute time.
- Bundle size, memory soak behaviour, and query counts per request
  are measured and reported in CI; architectural zeros (heavy
  editors out of the initial chunk, no silent catch, no dead code)
  are enforced mechanically, so regressions fail the build the same
  way failing tests do. Arbitrary-number budgets do not exist.
- A regression against the previous measurement blocks the change.
  Profiling identifies which phase is slow — input waiting, handler
  processing, rendering, network, or server — and the fix addresses
  that phase's architectural cause, not its symptom.
- Lab measurements are paired with real-session data where available,
  because device, network, and data-size reality is wider than any
  test fixture.
- Performance work is reported with before and after numbers, the
  data size and conditions measured, and what was not measured. An
  unmeasured performance claim is not a claim.
