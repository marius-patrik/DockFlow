# KiCad board synchronisation (slice 31) <!-- req:kicad-board-sync-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [kicad.md](kicad.md) §2. <!-- req:kicad-board-sync-0002 -->

## Identity <!-- req:kicad-board-sync-0003 -->

- A footprint carries `symbolPath` (`/<symbol uuid>`, KiCad's `(path …)` <!-- req:kicad-board-sync-0004 -->
  node in `.kicad_pcb`, parsed and serialised round-trip). Forward
  annotation stamps it; matching by path survives reference renames.
- Multi-unit packages annotate once per reference (first unit wins); <!-- req:kicad-board-sync-0005 -->
  power symbols (`#…`), symbols without a footprint, and
  `onBoard: false` symbols stay off the board and are reported.

## Engine (`plugins/pcb/functions/board-sync.ts`, pure) <!-- req:kicad-board-sync-0006 -->

- `planForwardAnnotation(board, schematic, options)` → `SyncReport` <!-- req:kicad-board-sync-0007 -->
  without mutating: `added`, `removed`, `changed[]`
  (`{reference, field, from, to}` for reference/value/footprint/net),
  `unchanged`, `warnings` (duplicate references, missing footprint
  assignment, locked extras kept, unmatched path), counts.
- `applyForwardAnnotation(board, schematic, options)` → <!-- req:kicad-board-sync-0008 -->
  `{ board, report }`; placement, angle, layer, locked state and
  routing survive; pad nets recompile from the schematic.
- Options: `matchBy: 'reference' | 'path'` (path falls back to <!-- req:kicad-board-sync-0009 -->
  reference for unstamped footprints, then stamps), `reassignFootprints`
  (replace libId/pads when the schematic footprint changed; off keeps
  the placed footprint and reports the divergence), `deleteExtraFootprints`
  (off keeps extras and reports them; locked extras always kept).
- `backAnnotate(board, schematic, options)` → `{ schematic, report }`: <!-- req:kicad-board-sync-0010 -->
  reference/value/footprint changes flow PCB → schematic, matched by
  path then reference; a rename colliding with an existing reference is
  refused and warned, never silently merged. Fields selectable.
- `footprintForSymbol(board, symbol)` / `symbolForFootprint(schematic, <!-- req:kicad-board-sync-0011 -->
  footprint)` — cross-probing lookups (path first, reference fallback).
- `syncReportText(report, direction)` — plain-text report for export. <!-- req:kicad-board-sync-0012 -->
- `updateBoardFromSchematic` (board.ts) keeps its signature and now <!-- req:kicad-board-sync-0013 -->
  delegates to `applyForwardAnnotation` with KiCad defaults
  (match by reference, reassign, delete extra).

## Server (`packages/server/src/kicad-board-sync.ts`, auto-MCP) <!-- req:kicad-board-sync-0014 -->

`kicad.boardSync.*`: `planForward` (preview), `applyForward`, <!-- req:kicad-board-sync-0015 -->
`backAnnotate`, `crossProbe` (symbol uuid or footprint uuid →
counterpart + reference). Protected procedures over the shared
board/schematic zod inputs; `symbolPath` joins the board input schema
so panel saves keep it.

## Panel <!-- req:kicad-board-sync-0016 -->

- New **Board sync** sidebar section in the schematic editor: <!-- req:kicad-board-sync-0017 -->
  match-by / reassign / delete-extra options, live change-report
  preview (added/removed/changed/warnings), Apply (forward),
  Back-annotate, report copy, and cross-probe buttons for the selected
  symbol ("Highlight on board") — the board editor selects and
  centres the footprint; selecting a footprint offers "Highlight in
  schematic" back. F8 / Update PCB button opens the same flow with
  defaults applied only after the report is shown in the section.
- No profile special cases; colours from theme vars. <!-- req:kicad-board-sync-0018 -->

## Verification <!-- req:kicad-board-sync-0019 -->

Unit tests: path matching across a rename, reference matching, <!-- req:kicad-board-sync-0020 -->
reassign off/on, delete-extra off/on + locked extra kept, multi-unit
single footprint, onBoard/power exclusion, pad-net recompile,
back-annotation rename/value/footprint + collision refusal,
cross-probe both ways, `(path …)` round-trip. Smoke: procedure
presence + MCP tool count. Parity boxes flip only for verified items.

## Preserved contract detail (former plan: kicad-board-sync.md; disposition: preserved) <!-- req:kicad-board-sync-0021 -->

Contract detail from the former plan that the rows above do not carry <!-- req:kicad-board-sync-0022 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for parity §2 "Netlist and board synchronisation": forward <!-- req:kicad-board-sync-0023 -->
annotation (F8) with options + change-report preview, back-annotation,
and cross-probing between schematic and board. No new dependencies;
the approved stack (custom engine, s-expression round-trip) covers it.
