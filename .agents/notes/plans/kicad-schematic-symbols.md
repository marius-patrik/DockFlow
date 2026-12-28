# KiCad schematic symbols depth (slice 27)

Status: landed 2026-12-27 (panel + engine + server + tests; parity
311 checked / 220 open, 332 kicad MCP tools). Field text properties
remain partial in `.agents/notes/parity/kicad.md` §2.

Contract for parity §2 "Symbols" (`.agents/notes/parity/kicad.md`). No new
dependencies; the pure engine is shared by panel and server so every
operation auto-projects as MCP tools through tRPC.

## Model

- `SymbolPin` gains optional `unit` (0 = common to all units, 1..n = that
  unit), `bodyStyle` (1 normal, 2 De Morgan alternate), `graphicStyle`
  and `hidden`. `SymbolGraphic` gains optional `unit` / `bodyStyle`.
  Absent means unit-common / style 1, so existing definitions are
  unchanged.
- `SymbolDef` gains optional `datasheet`, `footprintFilters` and derived
  `unitCount` / `bodyStyleCount` helpers (`symbolUnitCount`,
  `symbolBodyStyles`, `symbolPinsFor`, `symbolGraphicsFor`).
- `PlacedSymbol` gains optional `bodyStyle: 1 | 2`. `.kicad_sch` parse
  accepts KiCad 9 `(convert N)` and newer `(body_style N)`; serialise
  writes `(convert N)` to stay KiCad-9 compatible.
- `.kicad_sym` / `lib_symbols` parse assigns unit/body style from the
  sub-symbol name suffix (`Name_<unit>_<bodyStyle>`, unit 0 = common)
  and pin graphic style / hide / alternates; serialise regroups pins and
  graphics into per-unit/style sub-symbols.
- `placedPins` and canvas rendering select the placed unit + body style
  (falling back to style 1 when a definition has no alternate drawing),
  so connectivity, ERC and netlists see exactly the placed gate.
- Built-ins gain a real multi-unit part (`Logic:74HC00`, four NAND gates
  with De Morgan bodies + power unit), `power:PWR_FLAG`, net-tie,
  jumper, test point, mounting hole and logo symbols.

## Engine (`src/lib/kicad/schematic-symbols.ts`)

Pure, junk-tolerant functions over `Schematic` + a `SymbolDef[]` library:

- `chooserEntries(library, query, recents, favourites)` — ranked search
  (exact/prefix/name/keyword, diacritics-folded) with preview data
  (pins, units, body styles, footprint, fields) and recent/favourite
  flags; `recordRecentSymbol`, `toggleFavouriteSymbol`,
  `normalizeSymbolChooserState` for per-account persistence.
- `placeSymbolUnit(schematic, def, options)` — next free reference for
  the prefix (multi-unit placements of one package share the reference
  when `reference` is given), unit/body-style validation, power-symbol
  `#PWR` numbering; `nextUnitToPlace`, `remainingUnits`,
  `unitSuffix` / `displayReference` (U1A…U1E).
- `swapUnits(schematic, uuidA, uuidB)` and
  `swapGates(schematic, reference, unitA, unitB)` — exchange unit
  assignment of two placed units of one package, positions/fields stay.
- `pinTable(schematic, uuid)` — placed unit pins with name, number,
  electrical/graphic type, sheet position and compiled net name
  (no-connect flagged).
- `changeSymbol(schematic, uuid, def, options)` — replace library
  symbol keeping reference/position/angle/mirror/flags; field merge
  modes `keep` (instance fields win), `library` (library defaults win),
  `reset` (drop custom fields); unit clamped to the new unit count.
- `updateSymbolsFromLibrary(schematic, library, options)` — per-symbol
  or all: refresh embedded definitions from the library, report
  updated / unchanged / missing, same field merge modes.
- `symbolLinkStatus(schematic, library)` — per placed symbol:
  `current` (embedded matches library), `changed` (embedded differs),
  `missing` (not in library), `embedded-only`.
- `symbolProperties` / `applySymbolProperties` — the properties-dialog
  contract: reference/value/footprint/datasheet, position, angle,
  mirror, unit, body style, DNP/in-BOM/on-board/exclude-from-sim flags
  and custom fields with add/edit/reorder/remove/visibility; duplicate
  reference (outside the same multi-unit package) refused plainly.
- Power flag: `power:PWR_FLAG` pin is `power_out`; ERC treats a net
  carrying a PWR_FLAG as driven (no `power_pin_not_driven`).

## Server (`src/server/kicad-schematic-symbols.ts`)

`kicad.schematicSymbols.*` protected procedures over the same engine:
`chooser`, `place`, `pinTable`, `swapUnits`, `change`, `updateFromLibrary`,
`linkStatus`, `properties`, `applyProperties`. Schematic input gains
`bodyStyle`. All auto-MCP.

## Panel

- Symbol sidebar becomes the chooser: search, Favourites and Recently
  used groups, per-symbol preview (SVG drawing of the selected unit /
  body style, description, footprint, pin count, fields), favourite
  toggle, unit + body-style pickers for multi-unit parts, footprint
  preview line. Recents/favourites persist per account in localStorage.
- Placing a multi-unit part keeps the chooser armed on the next
  unplaced unit of the same reference; reference readout shows the
  unit suffix (U1A).
- Selected symbol gains a Symbols section: properties dialog (modal),
  pin table, unit swap / gate swap, body-style toggle, change-symbol
  picker, update-from-library (this symbol / all) with merge mode,
  link-status readout, edit-in-symbol-editor (library symbol or a
  copy) switching to the Symbol sub-editor seeded with that symbol.
- Canvas draws only the placed unit/body-style graphics and pins and
  labels multi-unit references with their suffix.

## Verification

Unit tests `tests/unit/kicad-schematic-symbols.test.ts` (chooser
ranking/recents/favourites, multi-unit placement + suffix + remaining,
unit/gate swap, pin table nets, change-symbol merge modes, update +
link status, properties validation/reorder/flags, body-style
parse/serialise round-trip, PWR_FLAG ERC) plus `scripts/kicad-smoke.ts`
slice-27 checks incl. MCP projection. Parity boxes flip only where the
panel + engine + tests all land; partials stay annotated.
