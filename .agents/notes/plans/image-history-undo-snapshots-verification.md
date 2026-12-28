# Image slice 37 — History, Undo & Snapshots Verification (§52)

Contract for parity §52 in `.agents/notes/parity/photoshop.md`, verifying the
§19 History, Undo & Snapshots surface. Follows the slice 30–36
pattern: catalogue as data, pure engine, server probes, panel
section, auto-MCP procedures. No new dependencies, no profile
special cases. All processing server-side; the panel only renders
server results.

Stacked on slice 36 (`agent/image-parity-slice36`, §51 retouching &
repair, 398 image tools; clean/committed at `312ad43a` when checked);
slice 37 adds 5 procedures → 403 image tools. Compound parity boxes
stay unchecked by convention (724 → 736 open with the 12 new §52
boxes).

## Scope

- `src/lib/image-history/catalogue.ts` — 12-case catalogue (state
  list + click-to-revert jump, undo/redo toggle vs step
  backward/forward, states cap + eviction, non-linear branch,
  visibility-undoable, snapshot kinds, auto-first/snapshot-on-save,
  new document / duplicate state, history + art-history brush
  source, purge + memory reclaim, edit log, persistence + legacy
  normalisation) with diacritics-folded search + summary, honest
  status per case.
- `src/lib/image-history/history-maths.ts` — pure, generic history
  machine over opaque state values (the live server stores full
  document records; the machine verifies the transition rules):
  - labelled past/present/future stacks, current-state indicator
    index, click-to-revert jump clamped to available depth with
    moved-count readout;
  - undo/redo as a toggle of the last edit vs step
    backward/forward walking multiple states; undo past the
    beginning and redo with an empty future are no-ops;
  - states cap via the existing `clampHistoryOptions` (1–200,
    oldest-first eviction; Photoshop's 1–1000 preference range is
    partial because each state is a full document record);
  - linear edit after undo clears the redo branch; non-linear
    keeps it reachable;
  - layer-visibility edits recorded only when
    `visibilityUndoable` is on, otherwise applied without a state;
  - snapshots full/merged/current-layer capture descriptors,
    rename/delete/restore, 50-snapshot cap, source-for-brush flag;
  - auto-create first snapshot on first edit, snapshot-on-save
    trigger decision;
  - new-document-from-snapshot/state descriptor (fresh id slot,
    empty snapshots, seeded edit log) and duplicate-state;
  - history brush source selection (snapshot preferred, state
    fallback, purged refusal) with opacity/flow blend; art-history
    style/area/tolerance dab plan;
  - purge clears past+future, keeps snapshots, estimates reclaimed
    bytes from per-state size; history-brush source after purge;
  - edit log session vs detailed formatting, 500-entry cap,
    file/metadata targets;
  - persistence round-trip (serialize/deserialize), legacy
    bare-document history entries normalised on read, corrupt
    payload falls back to empty history.
- `src/server/image-history-verify.ts` — server engine:
  - `historyReport(doc)` — live document history inventory:
    clamped options, snapshots by kind, edit-log depth/last entry,
    layer count, estimated per-state and capped-history bytes;
  - `historyProbe(id)` — deterministic fixture per case;
  - `verifyHistory()` — all probes, pass/fail evidence;
  - `historyPreview(doc, steps, nonLinear)` — server-rendered
    synthetic state timeline (edit sequence, jump applied, linear
    vs non-linear branch kept/cleared) as a PNG strip with
    past/present/future counts.
- Procedures (auto-MCP): `image.historyCatalogue`,
  `image.verifyHistory`, `image.historyProbe`,
  `image.historyReport`, `image.historyPreview` (5 new; names avoid
  the existing slice-9 `historyState/undo/redo/historyJump/
  purgeHistory/setHistoryOptions/*Snapshot/historyBrush`).
- Panel: `HistoryVerifySection` after Retouching & repair —
  catalogue search, document report, steps/non-linear preview,
  verify-all. Section strings land EN/CS/SK together
  (`image.historyVerify.*`).

## Honest scope

- The pure machine verifies transition rules over opaque values;
  live undo/redo/jump/purge/snapshot/brush mutations stay in the
  existing slice-9 server pipeline over full document records.
- States cap clamps to 200 (full-record states), not Photoshop's
  1000; annotated partial, never faked.
- Memory reclaim is an estimate from serialised state size, not an
  allocator measurement; partial where that matters.
- History persistence is the existing per-document history file +
  snapshots/edit log inside the document record; cross-device sync
  of history is not claimed.
