# KiCad annotation + ERC editor depth (PCB slice 30)

Contract for §2 Annotation + Electrical rules check completion, stacked on
slice 29 (hierarchy). No new dependencies, no profile special cases.

## Model

`Schematic.ercSettings` (root sheet carries project settings):

```ts
interface ErcSettings {
  severities: Record<string, 'error' | 'warning' | 'ignore'>;
  exclusions: Array<{ rule: string; reference?: string; message?: string;
                      sheetPath?: string; comment: string }>;
  /** Pin-conflict overrides keyed `typeA|typeB` (sorted), value severity or 'ok'. */
  pinConflicts: Record<string, 'error' | 'warning' | 'ok'>;
  gridMm: number;
}
```

Persisted in `.kicad_sch` as a `(dockflow_erc_settings "<json>")` node
(round-trips; KiCad ignores unknown top-level nodes on re-save in Dockflow
via the preserved-node path if the node is ever dropped by another tool —
settings then revert to defaults, stated plainly). Shared zod schematic
input carries it so panel saves keep it.

## Engine (`src/lib/kicad/schematic-annotation-erc.ts`)

- `normalizeErcSettings(junk)` — junk-tolerant repair, bounded.
- `PIN_ELECTRICAL_TYPES`, `defaultPinConflict(a, b)`,
  `pinConflictMatrix(settings)` — full 12×12 matrix as data;
  `setPinConflict(settings, a, b, verdict)` returns new settings.
- `annotateProject(root, options)` — hierarchy-wide annotation:
  scope `all | selected | sheet` (sheet = current sheet file),
  order `x-then-y | y-then-x`, numbering `first-free | by-sheet`
  (by-sheet: sheet index ×100 + sequence, KiCad style),
  existing `keep | reset`, `fillGaps`. Multi-unit packages (same
  libId + shared reference, or units of one placed package) annotate
  as one reference. Returns `{ schematic, changes[] }` with sheet path
  per change; preview = same call without committing (pure).
- `setReference(schematic, uuid, reference)` — manual edit with
  validation: pattern, duplicate detection package-aware (renaming one
  unit renames its package units), `#` power references refused for
  non-power symbols. Throws plain errors; returns updated schematic.
- `runErcProject(root, settings?)` — markers with location
  `{ x, y, sheetPath, sheetName, uuid? }` for click-to-locate, across
  root + subsheets. Checks: everything `runErcFull` does per sheet
  (unconnected/undriven/power, pin conflicts via editable matrix,
  duplicate/unannotated reference, missing footprint, off-grid wire
  endpoints, label-not-connected, similar labels, case conflicts)
  plus project checks: duplicate sheet name, global label dangling
  (single occurrence project-wide), sheet-pin mismatch / pin without
  label / label without pin (hierarchy issues), missing unit
  (multi-unit package with unplaced units). Exclusions and severities
  from settings apply; excluded markers returned separately with their
  comment. Returns `{ markers, excluded, counts }`.
- `excludeMarker(settings, marker, comment)` /
  `removeExclusion(settings, index)` / `setRuleSeverity(...)`.

`runErcFull` gains `pinConflicts` + marker locations (x/y/uuid) so the
single-sheet path shares the same matrix.

## Server (`src/server/kicad-schematic-checks.ts`, auto-MCP)

`kicad.schematicChecks.*`: `annotateProject` (preview flag),
`setReference`, `ercProject` (also the live-ERC endpoint the panel
calls debounced), `pinConflictMatrix`, `updateErcSettings`
(severity / exclusion add+remove / matrix cell / grid ops).
Existing `kicad.schematic.annotate` / `.erc` keep working.

## Panel (`SchematicChecksSection`)

Annotation controls (scope/order/numbering/existing/fill-gaps,
preview change list, apply), manual reference edit for the selected
symbol with duplicate feedback, ERC marker list with severity filter
and click-to-locate (select + centre), exclude-with-comment,
exclusions list, per-rule severity selects, pin-conflict matrix
editor (pair picker + verdict), live ERC via debounced server call
(600 ms after edits land, local result shown until server replies),
report export text/JSON.

## Verification

Unit tests `tests/unit/kicad-schematic-annotation-erc.test.ts` +
`scripts/kicad-smoke.ts` slice-30 checks (annotate by-sheet/first-free,
multi-unit one reference, manual duplicate refusal, matrix override
changes ERC verdict, exclusions stored + round-trip, project checks,
marker locations, MCP projection). Full tsc/headless remain
integration-verify debt under parallel load (standing caveat).

Status: landed slice 30 (354 checked / 177 open, 370 kicad tools).
