# CAD viewport interaction depth — contract (Fusion parity §2 remainder + §1 close, slice 35) <!-- req:cad-viewport-interaction-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:cad-viewport-interaction-0002 -->
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §§1–2. The earlier viewport
contract is [`cad-viewport.md`](cad-viewport.md) (slice 24); this
file is the slice-35 depth on top of it. No new dependencies, no
profile special cases.

## Scope <!-- req:cad-viewport-interaction-0003 -->

- §1 Close design: unsaved-changes decision engine (save/discard/cancel, <!-- req:cad-viewport-interaction-0004 -->
  autosave-aware) + panel prompt surface.
- §2 Exploded view (manual explode): per-component offsets from assembly <!-- req:cad-viewport-interaction-0005 -->
  centroid scaled by factor, manual overrides, reset.
- §2 Lasso / paint selection: point-in-polygon lasso and stroke-radius <!-- req:cad-viewport-interaction-0006 -->
  paint over projected entity points, add/remove modes.
- §2 Hover pre-highlight + entity tooltip: type + owning feature label, <!-- req:cad-viewport-interaction-0007 -->
  pre-highlight distinct from selection.
- §2 Inspect curvature comb / zebra stripes: vertex angle-deficit mean <!-- req:cad-viewport-interaction-0008 -->
  curvature, zebra band value from normal·view, comb samples along a curve.
- §2 Inspect accessibility / undercut: face draft vs pull direction, <!-- req:cad-viewport-interaction-0009 -->
  undercut face set + score for moulding.
- §2 Browser tree: components (nested), bodies, sketches, origins, joints, <!-- req:cad-viewport-interaction-0010 -->
  features; rename / reorder / suppress / isolate from tree.
- §2 Marking menu (radial context commands), shortcut bar (S) resolution, <!-- req:cad-viewport-interaction-0011 -->
  command search across all workspaces — over the §17 command catalogue
  and customisation sets, no profile special-casing.
- §2 SpaceMouse: support-status surface (WebHID availability + <!-- req:cad-viewport-interaction-0012 -->
  axis mapping catalogue).

## Engine / server / panel <!-- req:cad-viewport-interaction-0013 -->

Engine `plugins/cad/functions/viewport-interaction.ts` (pure, server-side processing <!-- req:cad-viewport-interaction-0014 -->
per architecture rule), procedures on `cad.viewport.*` (auto-MCP:
`closeDesign`, `explode`/`explodeTweak`/`explodeTweakCatalogue`,
`lassoPaint`, `hover`, `inspectSurface`, `browserTree`/`browserOp`,
`commands`, alongside the slice-24 `catalogue`/`resolve`/`namedView`/
`measure`/`section`/`selectBy`/`visibility`), panel surface in
`ViewportSection`, EN/CS/SK i18n, unit tests
`.dev/tests/unit/cad-viewport-interaction.test.ts`.

## Preserved contract detail (former plan: cad-viewport-interaction.md; disposition: preserved) <!-- req:cad-viewport-interaction-0015 -->

Contract detail from the former plan that the rows above do not carry <!-- req:cad-viewport-interaction-0016 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### CAD slice 35 — Viewport interaction depth (Fusion parity §2 remainder + §1 close) <!-- req:cad-viewport-interaction-0017 -->

Contract, top-down after slice 34 (history depth merged, dev 607 checked / 142 open): <!-- req:cad-viewport-interaction-0018 -->

- §2 SpaceMouse: honest support-status surface (WebHID availability + <!-- req:cad-viewport-interaction-0019 -->
  axis mapping catalogue); driver remains a dependency decision, not faked.

Engine `packages/client/src/lib/cad/viewport-interaction.ts` (pure, server-side processing <!-- req:cad-viewport-interaction-0020 -->
per architecture rule), procedures on `cad.viewport.*` (auto-MCP), panel
surface in `ViewportSection`, EN/CS/SK i18n, unit tests
`.dev/tests/unit/cad-viewport-interaction.test.ts`, requirements/TODO/requests updated
same change. Form follows function.
