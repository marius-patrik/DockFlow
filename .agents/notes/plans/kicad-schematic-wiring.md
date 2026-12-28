# PCB slice 28 — schematic wires, buses, labels

Status: done (2026-12-27), parity 311 → 330 checked / 201 open (19 boxes flipped). Parity: `.agents/notes/parity/kicad.md` §2
"Wires, buses, and connections" + label boxes in "Labels and hierarchy"
(sheet placement/navigation stays a later slice).

## Contract

Model (`src/lib/kicad/schematic.ts`, round-trips `.kicad_sch`):

- `Wire.kind`: `'wire' | 'bus'` (absent = wire); `Wire.color` (hex) and
  `Wire.width` (mm) from the stroke node. Buses serialise as `(bus …)`.
- `Schematic.busEntries`: `{ uuid, x, y, dx, dy }` — diagonal stub,
  serialises as `(bus_entry (at x y) (size dx dy) …)`.
- `Schematic.busAliases`: `{ name, members[] }` — serialises as
  `(bus_alias "NAME" (members "A" "B"))`.
- `SchematicLabel.shape` (`input|output|bidirectional|tri_state|passive`,
  global/hierarchical), `angle`, `justify`, `fontSize`, `bold`, `italic`,
  `color` from `(shape …)`, `(at x y angle)` and `(effects …)`.
- `Schematic.netColors`: per-net highlight colour assignment
  `{ [netName]: hex }`, persisted in the document JSON (panel/API state);
  the `.kicad_sch` file carries it on the wires of that net as stroke
  colour when assigned through the engine.

Connectivity (`compileNets`):

- Ordinary wires join geometry as before; bus geometry never joins pins
  directly. A bus carries the members named by labels on it: vector
  `DATA[0..7]` expands to `DATA0..DATA7`, group `{SDA SCL}` and alias
  names expand through `busAliases`.
- A wire labelled with a bus member name that reaches the bus through a
  bus entry joins that member's net; the same member on another bus
  segment (same bus label) is the same net.
- Same-name local labels join within the sheet; global labels join
  everywhere; hierarchical labels join by name within the sheet (sheet
  pins land with the hierarchy slice). Net naming precedence:
  global > hierarchical > local > power symbol > generated.

Engine (`src/lib/kicad/schematic-wiring.ts`, pure):

- `routeWire(from, to, mode)` — orthogonal / 45° / free point lists.
- `snapEndpoint(schematic, point, tolerance)` — nearest pin, wire
  endpoint/segment, label or junction.
- `addWire(schematic, points, options)` — inserts wire/bus, auto-adds
  junction dots on T-joins (endpoint landing mid-segment of another
  wire, or a crossing endpoint), dedupes.
- `toggleJunction`, `toggleNoConnect` — manual place/remove at a point.
- `parseBusName(text, aliases)` / `expandBusMembers` — vector, group
  and alias syntax with plain errors for junk.
- `addBusEntry(schematic, point, direction)` — diagonal stub whose far
  end lands on the bus; `busMembersAt(schematic, point)`.
- `dragWireSegment`, `dragWireEndpoint`, `breakWireAt`,
  `deleteWireSegment`, `deleteWireChain` (whole connected chain).
- `placeLabel(schematic, input)` — kind/shape/text properties,
  autoplace angle from the wire direction under the point.
- `assignNetColor(schematic, netName, color|null)` — stores the
  assignment and stamps wire stroke colour/thickness options.
- `netAtPoint(schematic, point)` — hover readout: net name, pins,
  labels, wire uuids (highlight from wire/label/pin).

Server (`src/server/kicad-schematic-wiring.ts`): `kicad.schematicWiring.*`
— route, snap, addWire, toggleJunction, toggleNoConnect, busName,
setBusAlias, addBusEntry, dragSegment, dragEndpoint, breakWire,
deleteWire, placeLabel, assignNetColor, netAtPoint. Protected,
zod-bounded, auto-MCP like every `kicad.*` procedure. The shared
schematic input schema carries the new model fields so panel saves
keep them.

Panel: new **Wiring** sidebar section (route mode orthogonal/45/free,
wire vs bus tool, label kind + shape, junction/no-connect toggles at
cursor, bus alias editor, net list with colour assignment, selected
wire segment/chain delete + break). Canvas: bus drawn thick, bus
entries diagonal, labels honour angle/colour, net colour on wires,
wire tool routes with the chosen mode and snaps endpoints, B/L/X/J
keys arm bus/label/no-connect/junction. Named history labels for every
commit. No new dependencies, no profile special cases.

## Verification

Unit tests `tests/unit/kicad-schematic-wiring.test.ts` (routing modes,
snap targets, T-join junctions, bus expansion/alias/entry connectivity,
label naming precedence, drag/break/delete chain, colour assignment,
`.kicad_sch` round-trip of bus/entry/alias/label shape), smoke checks
in `scripts/kicad-smoke.ts` incl. MCP projection, Biome on touched
files, bun-build panel + server.
