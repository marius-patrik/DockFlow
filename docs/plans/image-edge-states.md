# Image slice 24 — Error, empty & edge states (§39)

Contract for parity §39. No new dependencies, no profile special cases.
Compound boxes stay unchecked until every clause verifies. Recovery,
diagnosis and guard decisions are server-side pure engines; the client
renders the catalogue, the document health report and actionable choices.

## Shape

- `src/lib/image-edge-states.ts` — pure catalogue + planners:
  - Edge-case catalogue as data, grouped: open/recovery (corrupt or
    truncated PSD, unsupported feature, missing linked file, missing
    font, profile mismatch), resources (disk/scratch full on save or
    filter, GPU/server job failure with retry, network drop with queued
    ops), empty/locked (empty document, single background layer, locked
    layer edit, empty-selection operation, filter on empty layer),
    extremes (extremely large brush, 1-px document, fully transparent
    document, 32-bit negative values, CMYK 400% ink), history (undo
    past beginning, redo after new edit, purge then history brush) and
    collaboration (concurrent-edit conflict with resolution choices).
    Each entry: id, group, label, what the user sees, the actionable
    choices offered, honest status (`handled`/`status`), backing
    procedure. Diacritics-folded search.
  - `diagnoseOpen(name, bytes)` — magic-byte format detection plus PSD
    header validation (signature, version, channels, dimensions, depth,
    colour mode, declared section lengths vs actual bytes): verdict
    `open` / `open-recovered` (truncated after a readable header —
    composite/layer salvage attempted) / `refuse` with a plain,
    actionable message and choices (open recovered copy, open flattened,
    cancel). Unknown/unsupported formats refuse with the registry note.
  - `documentHealth(doc)` — structural report over a document-shaped
    value: empty (no layers), single background layer, locked layers,
    missing linked sources (placed linked layer without a source hash /
    reference), missing fonts (text layers naming fonts outside the
    known set), profile mismatch vs a working profile, fully
    transparent (caller supplies per-layer alpha coverage), 1-px /
    extreme dimensions, CMYK total ink over limit (caller supplies ink
    coverage), 32-bit negative sample count (caller supplies). Each
    finding: severity, plain message, actionable choices.
  - Guards: `guardEdit(layer)` (locked / background / adjustment /
    empty-layer filter), `guardSelection(selection, op)` (empty
    selection operations offer Select All / cancel instead of silently
    doing nothing), `guardBrush(size, canvas)` (extremely large brush
    clamps to a stated maximum relative to the canvas), each returning
    allow / refuse-with-choices, never a silent no-op.
  - History edge decisions: `historyEdge({undoDepth, redoDepth,
    purged, action})` — undo past beginning and redo with an empty
    branch are stated no-ops with the reason; a new edit clears redo in
    linear history (kept in non-linear); history brush after purge
    refuses with the snapshot alternative.
  - Resource decisions: `saveFailurePlan(errorKind)` for disk-full /
    scratch-full (keep document in memory, offer save-a-copy / free
    space / retry; never overwrite the last good file),
    `jobRetryPlan(attempts)` (bounded exponential backoff, then a
    plain failure with the CPU fallback stated), `offlineQueuePlan(ops)`
    (queued ops replay in order, conflicts surfaced, never dropped
    silently).
  - Conflict resolution: `conflictChoices(local, remote)` — keep mine /
    take theirs / keep both as a copy / merge layer-by-layer, with what
    each choice loses stated; layer-level diff summary (added, removed,
    changed by content hash).
- `src/server/image-edge-states.ts` — server engine:
  - `recoverOpen(name, buffer)` — real salvage: a truncated PSD whose
    header parses is opened via ag-psd when possible, else a recovered
    document is built from any embedded composite/thumbnail pixels
    sharp can read; a corrupt file with no salvageable pixels refuses
    plainly. The recovered document is marked in its name/metadata.
  - `healthReport(doc)` — decodes layer alpha coverage + CMYK ink +
    32-bit negatives from real pixels (sharp raw), font/link/profile
    checks from document state, returns `documentHealth` findings.
  - `verifyEdgeStates()` — deterministic fixture probes: truncated PSD
    header verdicts, corrupt bytes refusal, empty/single-background/
    locked/empty-selection/empty-filter guards, 1-px + transparent +
    large-brush + CMYK 400% + 32-bit negative health findings, history
    edges, disk-full/job-retry/offline-queue plans, conflict choices
    with a real layer diff, missing link/font/profile findings.
- Procedures (auto-MCP): `image.edgeCatalogue`, `image.verifyEdgeStates`,
  `image.edgeProbe`, `image.documentHealth`, `image.recoverOpen`
  (creates the recovered document), `image.conflictPlan` (two document
  ids → choices + layer diff).
- Panel: `EdgeStatesSection` — catalogue search grouped by area,
  document health report for the open document with findings and
  choices, verify-all evidence, recover-open file picker (corrupt /
  truncated file → recovered document or plain refusal).

## Honest scope

- Disk-full and GPU failure are decision plans verified against
  simulated error kinds; the server does not fill the disk or kill a
  GPU job to prove them. The save path already writes whole documents;
  the plan states keep-in-memory + save-a-copy + retry.
- Network-drop queueing reuses the collaboration offline queue shape;
  this slice verifies the replay/conflict plan, not a live socket drop.
- PSD salvage recovers what ag-psd/sharp can read (layers or composite);
  unsupported PSD features are reported by the existing fidelity
  report, not reconstructed.
- Missing-font detection compares text-layer font names with the known
  font set; substitution rendering stays with the type engine.
