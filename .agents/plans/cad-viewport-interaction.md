# CAD slice 35 — Viewport interaction depth (Fusion parity §2 remainder + §1 close)

Contract, top-down after slice 34 (history depth merged, dev 607 checked / 142 open):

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
- §2 SpaceMouse: honest support-status surface (WebHID availability +
  axis mapping catalogue); driver remains a dependency decision, not faked.

Engine `packages/client/src/lib/cad/viewport-interaction.ts` (pure, server-side processing
per architecture rule), procedures on `cad.viewport.*` (auto-MCP), panel
surface in `ViewportSection`, EN/CS/SK i18n, unit tests
`.dev/tests/unit/cad-viewport-interaction.test.ts`, requirements/TODO/requests updated
same change. Form follows function.
