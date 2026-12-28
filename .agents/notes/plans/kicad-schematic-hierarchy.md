# PCB slice 29 — schematic hierarchy

Status: done (2026-12-27), parity 330 → 343 checked / 188 open (13 boxes flipped). Parity: `.agents/notes/parity/kicad.md` §2
"Labels and hierarchy" + sheet navigator, cross-sheet net highlight,
annotation per sheet instance.

## Contract

Model (`src/lib/kicad/schematic.ts`, round-trips `.kicad_sch`):

- `Schematic.sheets: SheetInstance[]` — hierarchical sheet boxes placed
  on this sheet: `{ uuid, name, file, x, y, width, height, page?,
  fields?, pins: SheetPin[] }`. Serialises as KiCad `(sheet (at …)
  (size …) (property "Sheetname" …) (property "Sheetfile" …)
  (pin "NAME" shape (at …) …) (instances …))`.
- `SheetPin`: `{ uuid, name, shape, x, y }` — absolute position on the
  parent sheet edge; shape is the shared `LabelShape` direction set.
- `Schematic.subsheets: Record<string, Schematic>` — embedded subsheet
  documents keyed by sheet file name, so one document carries the whole
  hierarchy (panel state, API payloads, MCP). The `.kicad_sch` text of a
  sheet carries only its own sheet boxes; each subsheet serialises to
  its own file text. Reused subsheets: several `SheetInstance`s may
  reference the same `file`; they share the embedded document.
- `PlacedSymbol.instanceRefs?: Record<string, string>` — per-instance
  reference annotation keyed by instance path (`/sheetUuid/…`), so a
  reused subsheet annotates independently per instance. Absent means
  the symbol's own `reference` everywhere.

Connectivity:

- `compileNets` joins sheet pins as connection points on the parent
  sheet (pin name labels the net, hierarchical precedence).
- `compileProjectNets(root)` flattens the hierarchy: every sheet
  instance is expanded (cycle-safe), pins are reported with
  instance-path references, a hierarchical label inside a subsheet
  joins the parent net wired to the matching sheet pin, global labels
  join across all sheets, local labels stay sheet-scoped, power nets
  join by name. Net names keep the slice-28 precedence.
- `hierarchyIssues(root)` reports sheet-pin/hierarchical-label
  mismatches (pin without label, label without pin, shape conflicts),
  duplicate sheet names/files with different documents, missing
  subsheet documents and hierarchy cycles.

Engine (`src/lib/kicad/schematic-hierarchy.ts`, pure):

- `sheetTree(root)` — navigator tree (instance path, name, file, page,
  depth, pin/label counts, reused flag) with diacritics-folded search.
- `addSheet`, `updateSheet` (name/file/page/fields/geometry),
  `removeSheet`, `createSheetFromSelection` (moves selected symbols/
  wires/labels into a new subsheet, hierarchical labels + sheet pins
  generated for nets crossing the boundary), `importSheet` (attach a
  parsed schematic as a subsheet document).
- `addSheetPin`, `renameSheetPin` (propagates to the matching
  hierarchical label), `removeSheetPin`, `reorderSheetPins`,
  `syncSheetPins` (generate pins from the subsheet's hierarchical
  labels, drop orphaned pins on request).
- `renameHierarchicalLabel` (propagates to matching sheet pins in
  every parent instance).
- `intersheetRefs(root)` — for every global/hierarchical label, the
  other sheets/pages it appears on (`→ [2,3]` style reference text).
- `annotateInstances(root)` — per-instance references for reused
  subsheets (first-free numbering, stable for existing assignments),
  `instanceReference(symbol, path)` readout.
- `netHighlightAcrossSheets(root, netName)` — every wire/label/pin/
  symbol-pin location of a net across the hierarchy.

Server (`src/server/kicad-schematic-hierarchy.ts`, auto-MCP):
`kicad.schematicHierarchy.*` — tree, addSheet, updateSheet,
removeSheet, createFromSelection, importSheet, sheetPin
(add/rename/remove/reorder/sync), renameLabel, intersheetRefs,
projectNets, issues, annotateInstances, netHighlight. The shared
schematic zod input carries `sheets` + recursive `subsheets`
(depth/size bounded) so panel saves keep the hierarchy.

Panel: **Hierarchy** sidebar section — sheet navigator tree with
search, breadcrumb enter/leave navigation (double-click a sheet box
on canvas enters it), create sheet / from selection / import file,
sheet properties (name, file, page, fields), sheet-pin list
(add/rename/reorder/remove, sync from labels), intersheet reference
readout, hierarchy issues list. Canvas draws sheet boxes with pins
and direction shapes; hierarchical labels show intersheet refs.

Docs same-change: parity boxes flipped with evidence, PRD count,
what's-new, changelog, AGENTS held at 468 lines.
