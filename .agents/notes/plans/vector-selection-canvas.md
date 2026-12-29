# Vector slice 18 — Selection & Path Editing canvas completion (§5)

Contract for parity §5 remainder. Builds on slice 11 engines
(`selection.ts`, `selection-transform.ts`); no new dependencies, no
profile special cases. All geometry is the shared pure engine, consumed
identically by the panel and the server procedures (auto-MCP).

## Engine: `packages/client/src/lib/illustrator/direct-selection.ts`

- `directHitTest(doc, point, tolerance)` → nearest editable part among
  selectable path nodes (any depth): `{ kind: 'anchor' | 'handle-in' |
  'handle-out' | 'segment', ref: AnchorRef, point, distance }` or null.
  Anchors/handles win over segments at comparable distance. Segment ref
  names the segment's start anchor (wrapping on closed subpaths).
- `hoverAnchor(doc, point, tolerance)` → the anchor under the pointer
  when `viewPrefs.highlightAnchorsOnHover` is on, else null.
- `toggleAnchorRefs(current, refs)` → Shift-click anchor selection
  toggling (add missing, remove present), order-stable.
- `moveDirectionHandle(doc, ref, which, to, { breakHandles })` → sets
  one direction handle; on a smooth anchor the opposite handle mirrors
  through the anchor point (same length ratio preserved by reflection)
  unless `breakHandles` (Alt) or the anchor is a corner.
- `moveSegment(doc, ref, dx, dy)` → moves both segment endpoints and
  their handles.
- `selectionOverlay(doc, ids, anchorSelection)` → render model:
  combined bounds, 8 bounding-box handles, rotate zones outside the
  corners, per-node anchor states (filled = selected, hollow = not),
  handle lines for selected anchors, segment highlights (segment is
  highlighted when either endpoint is selected; `bothEnds` when both).
- `boundingBoxHit(bounds, point, tolerance)` → handle id, `'rotate'`
  for the zone just outside a corner, or null.
- `snappedMoveDelta(doc, movingPoints, delta, tolerance, excludeIds)` →
  smart-guide snapping for a drag: each moving point (selection bounds
  corners/centre, or dragged anchors) is offered to `smartSnap` at its
  moved position; the best snap adjusts the delta so the point lands
  exactly on the anchor/centre/intersection/tangent/path target.
  Returns `{ delta, snap }`.

## Panel wiring (`IllustratorPanel`)

- Direct Selection (A): click an anchor/handle/segment to select it
  (Shift toggles anchors), drag anchors (all selected anchors move,
  smart-snapped), drag direction handles (Alt breaks smooth mirroring),
  drag segments; marquee on empty canvas selects anchors partially
  (Shift adds); click a path body selects the object; Delete removes
  selected anchors/segment before whole objects.
- Selection overlay rendering for Select + Direct Selection: bounding
  box with 8 handles + rotate cursor zones, anchor filled/hollow
  states, handle lines, segment highlight; hover anchor highlight when
  the preference is on.
- Bounding-box dragging with the Selection tool: handles resize
  (Shift proportional, Alt from centre, flip past edge), Ctrl on a
  side handle shears, outside corners rotate (Shift = 15° steps).
  Live Shape widgets keep priority on a selected live shape.
- Object/anchor drags smart-snap (anchor/centre/intersection/tangent/
  path) with a status readout naming the snap kind.
- Named undo/redo: every commit and drag transaction records a step
  label; Undo/Redo status names the step; redo invalidates on commit.

## Server (auto-MCP)

- `illustrator.directSelection` query: hit test, hover anchor, overlay.
- `illustrator.directEdit` mutation: move anchors / segment / handle,
  snapped delta resolution.
- Existing `selectionQuery`/`transformSelection` unchanged.

## Verification

Unit tests `.dev/tests/unit/illustrator-direct-selection.test.ts`; smoke
checks in `.dev/scripts/illustrator-smoke.ts`; parity §5 boxes flipped with
evidence; plan status + PRD + changelog same-change.
