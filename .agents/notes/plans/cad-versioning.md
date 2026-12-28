# CAD §1 Versioning & Branching — slice 20 contract

Parity: `.agents/notes/parity/fusion360.md` §1 "Versioning and branching"
(11 boxes, all open before this slice; §1 documents/projects landed
in slice 19, so this is the next top-down block).

## Model

No schema change. Versions are hidden `cad_designs` rows named
`__version__:<designId>:<version>` (same precedent as slice 19
crash-recovery rows), filtered from every library/design listing.
The snapshot row's document is the design as saved, plus:

```ts
interface CadVersionInfo {          // snapshot rows only
  designId: number; version: number; branch: string;
  authorId: string; authorName: string;
  comment: string; milestone: boolean;
  source: 'save' | 'manual' | 'restore' | 'branch' | 'merge';
  createdAt: string;                // ISO
  contentHash: string;
}
interface CadVersioning {           // live designs, persisted in document
  branchName: string;               // 'main' unless branched
  branchedFrom?: { designId: number; version: number; branch: string };
  referencePins: Record<string, { designId: number; version: number }>;
  // key: component definition id (external reference)
}
```

`CadDesign.versionInfo?` / `CadDesign.versioning?`, bounded zod in
`cad-input.ts` so panel saves keep them. A branch is a copy-on-write
design row whose `versioning.branchedFrom` records the fork point;
it gets its own version sequence starting at v1 (source `branch`).

Every `cad.create` / `cad.save` writes a version snapshot when the
content hash differs from the latest version (identical re-saves and
metadata-only writes do not mint versions). Author is the session
user. Restore/merge/branch snapshot with their own `source`.

## Engine (`src/lib/cad/versioning.ts`, pure)

- `CAD_VERSION_PREFIX`, `cadVersionRowName`, `parseCadVersionRowName`.
- `normalizeCadVersionInfo` / `normalizeCadVersioning` — junk repair.
- `cadDesignContentHash` — stable-stringify FNV-1a over the design
  minus `versionInfo` (so a snapshot hashes like its source).
- `diffCadDesigns(a, b)` — feature added/removed/changed (by id),
  parameter added/removed/changed (name, from→to), component
  definition/instance changes, document-meta field changes, feature
  kind-count deltas. Changed feature ids are the geometry-diff
  highlight set the panel renders.
- `mergeCadDesigns(base, ours, theirs, resolutions?)` — feature-level
  three-way merge: one-sided change/delete/add wins; both-sided
  divergent change, delete-vs-change and both-added-different are
  conflicts (kept as ours unless a resolution picks theirs);
  parameters merge the same way by name; remaining top-level keys
  merge one-sided, both-sided divergence conflicts. Returns the
  merged design plus applied/conflict reports.
- `cadReferenceStatus(design, latestByDesignId)` — per external
  component definition: pinned version, latest version, out-of-date.
- `cadWhereUsed(designId, entries)` — designs whose component
  definitions reference it (assembly/drawing host), plus branches
  forked from it.
- `cadBranchNameError` — branch-name validation.

## Server (`src/server/cad-versioning.ts`, auto-MCP)

`cad.versioning.list/snapshot/preview/restore/annotate/compare/
branch/mergePreview/merge/references/pinReference/updateReferences/
whereUsed`. All owner-scoped; read-only designs refuse restore/merge/
pin writes; preview returns the snapshot flagged read-only and never
writes. Merge base is the source branch's fork-point snapshot.
Reference pins are honoured at recompute: `cad-assembly` resolves a
pinned external definition from its version snapshot instead of the
live design. Purging a design (slice 19) also deletes its version
rows.

## Panel

`VersionsSection` sidebar: version list (number, author, time,
comment, milestone flag, source), snapshot-now with comment,
preview (opens read-only), restore, annotate, compare two versions
(feature/parameter diff with changed-feature highlight list),
branch from current or a version, merge a branch back with conflict
report + per-conflict ours/theirs choice, references list with
pin/update/out-of-date warning, where-used list. EN/CS/SK
`cadVersions.*`.

## Honest partials

Geometry diff is feature-level (changed feature ids + kind counts +
version thumbnails), not a per-face B-rep boolean diff. Merge is
feature/parameter/top-level-key granularity; sketch-internal entity
edits conflict as a whole-feature change. Collaboration (§1 next
subsection) and import/export breadth remain later slices.

## Status

Slice 20 landed 2026-12-27: parity 370 → 381 checked / 338 open
(§1 versioning & branching complete). Next §1 blocks: collaboration,
import/export breadth, round-trip fidelity.
