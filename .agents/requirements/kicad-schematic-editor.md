# KiCad schematic editor depth (slice 26)

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [kicad.md](kicad.md) §2.

## Engine (`packages/client/src/lib/kicad/schematic-editor.ts`, pure)

- Item model: every schematic item has uuid + kind
  (`symbol|wire|label|junction|noConnect`) + axis-aligned bounds
  (symbol bounds from placed pins + body extent; wire/label/point bounds
  from geometry). `schematicItems`, `itemBounds`, `schematicBounds`.
- Selection: `boxSelect(schematic, rect, mode, filter)` — `contain`
  (bounds fully inside) / `intersect` (bounds overlap), optional kind
  filter; `selectionFilter` normalisation (junk-tolerant, empty = all).
- Find: `findInSchematic(schematic, query)` matches reference, value,
  footprint, datasheet, custom fields, label text and compiled net
  names (diacritics-folded, ranked exact > prefix > substring);
  `replaceFieldValues(schematic, {field, find, replace, regex})`
  rewrites value/footprint/datasheet/custom-field values, returns
  count + changed uuids, invalid regex throws plainly.
- Block operations on a uuid set: `moveSelection`, `rotateSelection`
  (about selection centre, symbols/labels/wires/junctions rotate,
  symbol angle advances), `mirrorSelection` (x/y about centre),
  `copySelection` (fresh uuids, offset, symbols re-annotated to next
  free reference unless `keepAnnotation`), `deleteSelection`,
  `duplicateSelection` (copy + offset, incremental references).
- Align/distribute: `alignSelection` (left/centreX/right/top/centreY/
  bottom over item bounds), `distributeSelection` (horizontal/vertical
  equal centre spacing, needs ≥3).
- Inspector: `inspectItem` returns editable property rows for a symbol
  (reference/value/footprint/datasheet/x/y/angle/mirror/unit/flags +
  custom fields) or label/wire summary; `applyInspectorEdit` applies
  one validated edit (numbers clamped/finite, reference non-empty,
  duplicate reference reported not applied silently).
- Net highlight: `netHighlight(schematic, netNameOrPoint)` returns the
  net name plus symbol/wire/label/junction uuids on that net, computed
  from pin/wire/label geometry (same connectivity as `compileNets`).
- View: `fitView(bounds, viewport, padding)` and `zoomPreset`
  (fit-sheet/fit-selection/100%/in/out) returning `{x,y,scale}` with
  scale clamped 0.5–40; `gridSnapPoint` honours snap override.
- History: `SchematicHistory` pure stack — `pushHistory` (named step,
  redo tail truncated, cap 100), `undoHistory`, `redoHistory`,
  `historyLabels` for the named-step list. Snapshots are schematic
  documents (structured clone by caller).

## Server (`packages/server/src/kicad-schematic-editor.ts`)

`kicad.schematicEditor.*` protected procedures, auto-MCP, schematic
input via the shared bounded `schematicInput`:
`items`, `boxSelect`, `find`, `replaceFields`, `block`
(move/rotate/mirror/copy/delete/duplicate/align/distribute),
`inspect`, `applyEdit`, `netHighlight`, `fitView`.
Mutations return the whole updated schematic (preserved/embedded
stripped like other schematic procedures) plus affected uuids.

## Panel

Schematic sub-editor gains: shift-click multi-select, drag-box
selection (contain left→right, intersect right→left, KiCad-style),
selection-filter toggles, Find bar in the sidebar (results click to
select + centre), align/distribute + block rotate/mirror/duplicate/
delete buttons for multi-selection, inspector property editor for the
primary selection, named undo/redo (toolbar buttons + Ctrl+Z/Y via
canvas keys, history label readout), hover net highlight (wire/label/
pin under cursor highlights its net), zoom fit-sheet/fit-selection/
100% buttons. Single-selection behaviour (drag, rotate, mirror,
duplicate, delete, nudge) unchanged.

## Verification

Unit tests `.dev/tests/unit/kicad-schematic-editor.test.ts`; smoke checks
in `.dev/scripts/kicad-smoke.ts` incl. MCP projection count; parity boxes
flipped only for behaviour wired in the panel.
