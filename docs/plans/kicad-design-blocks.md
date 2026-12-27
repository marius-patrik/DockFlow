# KiCad design blocks + schematic cleanup (PCB slice 34)

Contract for §2 design blocks, schematic cleanup and grid alignment.
No new dependencies; no profile special cases (panel section is shared
chrome, colours from theme vars).

## Model (`src/lib/kicad/schematic-design-blocks.ts`)

- `DesignBlock`: id, name, description, scope (`project` | `account`),
  createdAt, bounds (mm, origin-normalised), symbols / wires / labels /
  junctions / noConnects / graphics captured relative to the selection
  origin, `embeddedSymbols` for the libIds used (self-contained),
  `instanceFields`: per-reference field names exposed for per-instance
  override (Value/Footprint/Datasheet + custom fields present).
- `createDesignBlock(schematic, uuids, {name, description, scope})`:
  empty uuid list captures the whole sheet; coordinates rebased so the
  selection bounds start at (0,0); `previewSvg` renders wires, symbol
  boxes + references and labels as an escaped standalone SVG.
- `placeDesignBlock(schematic, block, {x, y, keepAnnotation,
  instanceFields})`: fresh uuids, offset placement, references
  re-annotated unique per prefix unless kept, per-instance field
  overrides keyed by template reference (Value/Footprint/Datasheet or
  custom field, created when absent), missing embedded symbol defs
  merged in. Returns `{schematic, newUuids, referenceMap}` — this is
  the hierarchical-reuse path: one block, many instances, each with
  its own fields.
- Library: `upsertDesignBlock` (same name+scope replaces),
  `removeDesignBlock`, `searchDesignBlocks` (diacritics-folded),
  `serializeDesignBlockLibrary` / `parseDesignBlockLibrary`
  (junk-tolerant JSON; panel persists per account in localStorage,
  project-scoped blocks travel in the exported library file).

## Cleanup + grid alignment (same engine file)

- `cleanupSchematic(schematic, options)`: removes dangling wires
  (both endpoints unconnected — no pin, label, junction or other wire
  point/segment), dangling labels (not on any wire/pin and unique
  name), orphan junctions/no-connects, and unused embedded symbol
  definitions. Power/ground symbols (`#` references) and global
  labels are never removed. Returns the schematic plus a report of
  every removal; `dryRun` reports without changing.
- `gridAlignmentReport(schematic, gridMm)`: every symbol, wire point,
  label, junction and no-connect off the grid, with nearest grid
  point and delta. `alignSchematicToGrid` snaps them (wire points
  move together per wire so segments stay axis-aligned where they
  were) and returns the report of what moved.

## Server (`src/server/kicad-design-blocks.ts`, auto-MCP)

`kicad.designBlocks.*`: `create`, `place`, `library` (search/upsert/
remove/parse/serialize over a supplied library), `cleanup`,
`gridAlignment` (report or apply). Schematic in/out follows the
existing `schematicInput`/`toSchematic` contract.

## Panel

`DesignBlocksSection` in the schematic sidebar: name/description/
scope, save selection (or whole sheet) as block, library list with
preview thumbnail, search, place at offset with per-instance field
overrides, delete, export/import library JSON, cleanup report +
apply, grid alignment report + apply. EN/CS/SK `kicadDesignBlocks.*`.
