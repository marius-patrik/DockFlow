# Vector core engine & document model (§27)

Slice 33. No new dependencies, no profile special cases.

Contract: pure engine `packages/client/src/lib/illustrator/core-engine.ts` over the
existing document model (junk-tolerant, bounded recursion), server
procedures `illustrator.coreCatalogue` / `illustrator.coreOp`
(auto-MCP), File panel "Core engine" section, EN/CS/SK keys.

Scope: scene-graph audit (stable/duplicate ids, orphan layer refs,
depth), appearance/live-effect evaluation order, uniform-grid spatial
index + rect query, bounds hit-testing with zoom tolerance, named
undo-history coalescing (drag = one step), co-editing conflict
resolution model (per-object last-writer + tombstones, per-user undo
filter), viewport virtualisation plan, deterministic export hash,
performance-budget estimate vs the 16 ms drag frame, autosave plan.

Honest partials: GPU preview pixel-parity, ICC/text/geometry kernels
(their own sections), live co-editing transport and server streaming
remain open; this slice lands the auditable models + readouts.
