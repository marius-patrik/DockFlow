# Styling slice: live geometry probe (§X authoring + §Y assertions) <!-- req:styling-geometry-probe-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Headless per-profile assertions run in verify's headless section (`.dev/scripts/geometry-probe-headless.ts`). <!-- req:styling-geometry-probe-0002 -->

## Why <!-- req:styling-geometry-probe-0003 -->

Spacing is a hard contract (one `--shell-spacing` token, one owner per <!-- req:styling-geometry-probe-0004 -->
junction, equal gaps everywhere), but until now it was verified by eye
and by CSS token assertions (`.dev/tests/unit/spacing.test.ts`). A profile,
a density preset or a hand-edited layer can still produce a 2x junction
or a fractional offset that nobody sees until it looks wrong. The probe
measures the rendered shell and names every junction that disagrees
with the token, live, inside layout edit mode where the fix happens.

## Contract <!-- req:styling-geometry-probe-0005 -->

Pure engine, no DOM (`packages/client/src/lib/geometry-probe/`): <!-- req:styling-geometry-probe-0006 -->

- `ProbeRect` — `{ id, label, left, top, right, bottom }` in viewport px. <!-- req:styling-geometry-probe-0007 -->
- `ProbeInput` — `{ spacing, mainGap, viewport, regions, shellRoot?, <!-- req:styling-geometry-probe-0008 -->
  mainCard?, pinned?, dockOffset? }`; a region is `{ id, label, axis,
  rect, elements }` (`axis: 'x'` for bars, `'y'` for the sidebar
  column).
- `measureGeometry(input): ProbeMeasurement[]` — each measurement is <!-- req:styling-geometry-probe-0009 -->
  `{ id, kind, label, value, expected, status, segment }` where
  `segment` is the line to draw (`{ x1, y1, x2, y2 }`) and status is
  `pass | info | warn | fail`:
  - sibling gaps in every region vs `--shell-spacing`: equal (±0.5px) <!-- req:styling-geometry-probe-0010 -->
    passes, larger is `info` (flex-grow / margin-auto space is
    legitimate), smaller or overlapping fails;
  - region start/end insets (first/last element to the region edge) <!-- req:styling-geometry-probe-0011 -->
    vs the token for bars; the sidebar column checks its block insets;
  - shell root insets vs the viewport, expected 0 on every side: the <!-- req:styling-geometry-probe-0023 -->
    fixed-height frame fills the window exactly, so any inset is dead
    space on that edge alone (a reserved root scrollbar gutter once
    measured 10px right vs 0px left, issue #1824); the headless pass
    fails when the shell root is absent or unmeasured;
  - main positioning-box inset vs `--main-gap / 2` on each side that <!-- req:styling-geometry-probe-0012 -->
    faces chrome or a window edge (the visible card border sits the
    other half inside the Dockview slot, so the full visible gap is
    `--main-gap`);
  - floating-dock edge offset vs the `general.pinnedDockOffset` <!-- req:styling-geometry-probe-0013 -->
    setting, and pinned-button pitch vs button + spacing;
  - fractional element origins warn (sub-pixel chrome blurs and eats <!-- req:styling-geometry-probe-0014 -->
    the snapped gap on one side only).
- `summariseMeasurements(measurements)` — counts per status plus the <!-- req:styling-geometry-probe-0015 -->
  warn/fail list, worst first.

DOM collection + rendering (`packages/client/src/components/GeometryProbeOverlay.tsx`, <!-- req:styling-geometry-probe-0016 -->
lazy with the edit panel, so zero shell-chunk cost):

- Reads `[data-shell-region]` containers, `[data-shell-element]` <!-- req:styling-geometry-probe-0017 -->
  wrappers, `[data-window-backdrop]` (the shell root),
  `.dockflow-main-card`, `[data-pinned-surface]` and its
  buttons, and the live `--shell-spacing` / `--main-gap` computed
  values — the same rects any profile produces, no profile branches.
- Re-measures on resize and on a 300ms tick while enabled (dragging an <!-- req:styling-geometry-probe-0018 -->
  element in edit mode updates the readout live).
- Draws one segment + px label per measurement, coloured by status <!-- req:styling-geometry-probe-0019 -->
  from theme vars (`--success` / `--warning` / `--destructive` /
  `--muted-foreground`); pointer-events none, below the edit panel.

Edit panel (`ShellEditPanel`): a "Geometry probe" toggle with the <!-- req:styling-geometry-probe-0020 -->
token readout, pass/info/warn/fail counts and the warn/fail list.
Off by default; nothing persists (authoring tool, not a preference).

## Out of scope / follow-up <!-- req:styling-geometry-probe-0021 -->

- Panel-interior junctions (tab strip, omnibar internals): add rect <!-- req:styling-geometry-probe-0022 -->
  groups when those surfaces expose stable data attributes.
