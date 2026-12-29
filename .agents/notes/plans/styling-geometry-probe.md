# Styling slice: live geometry probe (§X authoring + §Y assertions)

Status: implemented; headless per-profile assertions in verify's
headless section (`.dev/scripts/geometry-probe-headless.ts`: every built-in
profile seeded signed-out plus the signed-in shell, screenshot per
profile, coverage failures when a named assertion cannot run).
Checklist: `.agents/notes/requirements/styling-engine.md` §X/§Y.

## Why

Spacing is a hard contract (one `--shell-spacing` token, one owner per
junction, equal gaps everywhere), but until now it was verified by eye
and by CSS token assertions (`.dev/tests/unit/spacing.test.ts`). A profile,
a density preset or a hand-edited layer can still produce a 2x junction
or a fractional offset that nobody sees until it looks wrong. The probe
measures the rendered shell and names every junction that disagrees
with the token, live, inside layout edit mode where the fix happens.

## Contract

Pure engine, no DOM (`packages/client/src/lib/geometry-probe/`):

- `ProbeRect` — `{ id, label, left, top, right, bottom }` in viewport px.
- `ProbeInput` — `{ spacing, mainGap, viewport, regions, mainCard?,
  pinned?, dockOffset? }`; a region is `{ id, label, axis, rect,
  elements }` (`axis: 'x'` for bars, `'y'` for the sidebar column).
- `measureGeometry(input): ProbeMeasurement[]` — each measurement is
  `{ id, kind, label, value, expected, status, segment }` where
  `segment` is the line to draw (`{ x1, y1, x2, y2 }`) and status is
  `pass | info | warn | fail`:
  - sibling gaps in every region vs `--shell-spacing`: equal (±0.5px)
    passes, larger is `info` (flex-grow / margin-auto space is
    legitimate), smaller or overlapping fails;
  - region start/end insets (first/last element to the region edge)
    vs the token for bars; the sidebar column checks its block insets;
  - main positioning-box inset vs `--main-gap / 2` on each side that
    faces chrome or a window edge (the visible card border sits the
    other half inside the Dockview slot, so the full visible gap is
    `--main-gap`);
  - floating-dock edge offset vs the `general.pinnedDockOffset`
    setting, and pinned-button pitch vs button + spacing;
  - fractional element origins warn (sub-pixel chrome blurs and eats
    the snapped gap on one side only).
- `summariseMeasurements(measurements)` — counts per status plus the
  warn/fail list, worst first.

DOM collection + rendering (`packages/client/src/components/GeometryProbeOverlay.tsx`,
lazy with the edit panel, so zero shell-chunk cost):

- Reads `[data-shell-region]` containers, `[data-shell-element]`
  wrappers, `.dockflow-main-card`, `[data-pinned-surface]` and its
  buttons, and the live `--shell-spacing` / `--main-gap` computed
  values — the same rects any profile produces, no profile branches.
- Re-measures on resize and on a 300ms tick while enabled (dragging an
  element in edit mode updates the readout live).
- Draws one segment + px label per measurement, coloured by status
  from theme vars (`--success` / `--warning` / `--destructive` /
  `--muted-foreground`); pointer-events none, below the edit panel.

Edit panel (`ShellEditPanel`): a "Geometry probe" toggle with the
token readout, pass/info/warn/fail counts and the warn/fail list.
Off by default; nothing persists (authoring tool, not a preference).

## Out of scope / follow-up

- Panel-interior junctions (tab strip, omnibar internals): add rect
  groups when those surfaces expose stable data attributes.
