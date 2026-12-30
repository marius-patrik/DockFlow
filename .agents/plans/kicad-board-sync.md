# KiCad board synchronisation (slice 31)

Contract for parity §2 "Netlist and board synchronisation": forward
annotation (F8) with options + change-report preview, back-annotation,
and cross-probing between schematic and board. No new dependencies;
the approved stack (custom engine, s-expression round-trip) covers it.

## Identity

- A footprint carries `symbolPath` (`/<symbol uuid>`, KiCad's `(path …)`
  node in `.kicad_pcb`, parsed and serialised round-trip). Forward
  annotation stamps it; matching by path survives reference renames.
- Multi-unit packages annotate once per reference (first unit wins);
  power symbols (`#…`), symbols without a footprint, and
  `onBoard: false` symbols stay off the board and are reported.

## Engine (`packages/client/src/lib/kicad/board-sync.ts`, pure)

- `planForwardAnnotation(board, schematic, options)` → `SyncReport`
  without mutating: `added`, `removed`, `changed[]`
  (`{reference, field, from, to}` for reference/value/footprint/net),
  `unchanged`, `warnings` (duplicate references, missing footprint
  assignment, locked extras kept, unmatched path), counts.
- `applyForwardAnnotation(board, schematic, options)` →
  `{ board, report }`; placement, angle, layer, locked state and
  routing survive; pad nets recompile from the schematic.
- Options: `matchBy: 'reference' | 'path'` (path falls back to
  reference for unstamped footprints, then stamps), `reassignFootprints`
  (replace libId/pads when the schematic footprint changed; off keeps
  the placed footprint and reports the divergence), `deleteExtraFootprints`
  (off keeps extras and reports them; locked extras always kept).
- `backAnnotate(board, schematic, options)` → `{ schematic, report }`:
  reference/value/footprint changes flow PCB → schematic, matched by
  path then reference; a rename colliding with an existing reference is
  refused and warned, never silently merged. Fields selectable.
- `footprintForSymbol(board, symbol)` / `symbolForFootprint(schematic,
  footprint)` — cross-probing lookups (path first, reference fallback).
- `syncReportText(report, direction)` — plain-text report for export.
- `updateBoardFromSchematic` (board.ts) keeps its signature and now
  delegates to `applyForwardAnnotation` with KiCad defaults
  (match by reference, reassign, delete extra).

## Server (`packages/server/src/kicad-board-sync.ts`, auto-MCP)

`kicad.boardSync.*`: `planForward` (preview), `applyForward`,
`backAnnotate`, `crossProbe` (symbol uuid or footprint uuid →
counterpart + reference). Protected procedures over the shared
board/schematic zod inputs; `symbolPath` joins the board input schema
so panel saves keep it.

## Panel

- New **Board sync** sidebar section in the schematic editor:
  match-by / reassign / delete-extra options, live change-report
  preview (added/removed/changed/warnings), Apply (forward),
  Back-annotate, report copy, and cross-probe buttons for the selected
  symbol ("Highlight on board") — the board editor selects and
  centres the footprint; selecting a footprint offers "Highlight in
  schematic" back. F8 / Update PCB button opens the same flow with
  defaults applied only after the report is shown in the section.
- No profile special cases; colours from theme vars.

## Verification

Unit tests: path matching across a rename, reference matching,
reassign off/on, delete-extra off/on + locked extra kept, multi-unit
single footprint, onBoard/power exclusion, pad-net recompile,
back-annotation rename/value/footprint + collision refusal,
cross-probe both ways, `(path …)` round-trip. Smoke: procedure
presence + MCP tool count. Parity boxes flip only for verified items.
