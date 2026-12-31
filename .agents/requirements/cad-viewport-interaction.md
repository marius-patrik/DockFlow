# CAD viewport interaction depth — contract (Fusion parity §2 remainder + §1 close, slice 35)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §§1–2. The earlier viewport
contract is [`cad-viewport.md`](cad-viewport.md) (slice 24); this
file is the slice-35 depth on top of it. No new dependencies, no
profile special cases.

## Scope

- §1 Close design: unsaved-changes decision engine (save/discard/cancel,
  autosave-aware) + panel prompt surface.
- §2 Exploded view (manual explode): per-component offsets from assembly
  centroid scaled by factor, manual overrides, reset.
- §2 Lasso / paint selection: point-in-polygon lasso and stroke-radius
  paint over projected entity points, add/remove modes.
- §2 Hover pre-highlight + entity tooltip: type + owning feature label,
  pre-highlight distinct from selection.
- §2 Inspect curvature comb / zebra stripes: vertex angle-deficit mean
  curvature, zebra band value from normal·view, comb samples along a curve.
- §2 Inspect accessibility / undercut: face draft vs pull direction,
  undercut face set + score for moulding.
- §2 Browser tree: components (nested), bodies, sketches, origins, joints,
  features; rename / reorder / suppress / isolate from tree.
- §2 Marking menu (radial context commands), shortcut bar (S) resolution,
  command search across all workspaces — over the §17 command catalogue
  and customisation sets, no profile special-casing.
- §2 SpaceMouse: support-status surface (WebHID availability +
  axis mapping catalogue).

## Engine / server / panel

Engine `packages/client/src/lib/cad/viewport-interaction.ts` (pure, server-side processing
per architecture rule), procedures on `cad.viewport.*` (auto-MCP:
`closeDesign`, `explode`/`explodeTweak`/`explodeTweakCatalogue`,
`lassoPaint`, `hover`, `inspectSurface`, `browserTree`/`browserOp`,
`commands`, alongside the slice-24 `catalogue`/`resolve`/`namedView`/
`measure`/`section`/`selectBy`/`visibility`), panel surface in
`ViewportSection`, EN/CS/SK i18n, unit tests
`.dev/tests/unit/cad-viewport-interaction.test.ts`.
