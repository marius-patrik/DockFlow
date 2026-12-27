# KiCad schematic pin/group editing + directives (slice 38)

Contract for parity §2 remainder (409 checked / 122 open on slice 37):
pin/group editing, unit auto-placement, net-class directive labels,
custom directive rule parameters, SPICE-vs-net directive distinction.

## Model

- `PlacedSymbol.pinSwaps?: Record<string,string>` — per-placement pin
  number remap (involution: swapping 1↔2 stores both directions;
  swapping again restores identity and drops the entry). Applied in
  `placedPins` so net compilation, pin table and ERC see swapped
  numbers; geometry stays with the physical pin position. Serialised
  as `(dockflow_pin_swaps "1=2")` inside the symbol node, parsed back.
- `SchematicLabel.kind` gains `netclass_flag`; label gains
  `netClass?: string` and `ruleParams?: NetClassRuleParams`
  (clearance/trackWidth/viaDiameter/viaDrill/diffPairWidth/
  diffPairGap in mm, priority integer). Serialised in KiCad
  netclass-flag shape: `(netclass_flag "Power" (length 2.54)
  (shape round) (at x y angle) (effects …) (uuid …)
  (property "Netclass" "Power" …) (property "Clearance" "0.3mm" …))`;
  parsed back including property rule parameters with mm/mil/inch
  suffixes. A flag joins the net at its point for assignment only; it
  never names the net.

## Engine (`src/lib/kicad/schematic-directives.ts`, pure)

- `swappablePinGroups(schematic, uuid)` — pins of the placed unit
  grouped by electrical type (hidden excluded), groups of ≥2.
- `swapPins(schematic, uuid, pinA, pinB)` — validates both pins exist
  on the unit, differ, share electrical type; composes with existing
  remap (swap is on physical positions, reported in effective
  numbers); returns message + effective mapping.
- `clearPinSwaps`, `pinSwapReport` (effective number per physical pin).
- `autoPlaceRemainingUnits(schematic, reference, options)` — places
  every unplaced unit of the package in a row/column grid anchored at
  the first placed unit, pitch from pin extents snapped to 1.27 mm,
  skipping cells occupied by existing symbols; same fields/angle/
  body style as the anchor. Returns placed units + positions.
- `placeNetClassDirective(schematic, {x,y,netClass,ruleParams})`,
  `updateNetClassDirective`, `removeNetClassDirective`.
- `netClassAssignments(schematic)` — per compiled net: winning class
  (highest priority, then first flag), merged rule params, all flags,
  conflict list when flags disagree on class at equal priority.
  Nets with no flag report `netClass: null`.
- `classifySchematicText(text)` — `spice` (`.tran/.ac/.dc/.op/
  .model/.subckt/.param/.ic/.nodeset/.save/.probe/.options/.temp/
  .step/.mc/.noise/.tf/.pz/.sens/.four/.disto/.lib/.include/.end`),
  `netclass` (`netclass:`/`netclass=` prefix forms), else `text`.
- `directiveInventory(schematic)` — net-class flags with resolved
  net, SPICE directive texts, plain texts; counts per kind. SPICE
  directives are never treated as net directives and vice versa.

## Server (auto-MCP `kicad.schematicDirectives.*`)

`pinGroups`, `swapPins`, `clearPinSwaps`, `autoPlaceUnits`,
`placeDirective`, `updateDirective`, `removeDirective`,
`assignments`, `inventory`, `classify`. Bounded zod inputs; schematic
in/out like sibling routers (embedded/preserved stripped).

## Panel

New **Pins & directives** section in the schematic sidebar:
selected-symbol swappable groups with pin-pair swap + clear,
auto-place remaining units (row/column), net-class directive form
(class name + rule params) placed at the selected label/symbol point
or sheet origin offset, assignment table (net → class, params,
conflicts), directive inventory split SPICE vs net-class vs text.
EN/CS/SK strings.

## Verification

Unit tests `tests/unit/kicad-schematic-directives.test.ts`: swap
eligibility/composition/restore, net compile sees swapped pins,
auto-place grid + occupancy skip, directive place/assign/conflict/
priority, rule-param merge, classify matrix, inventory separation,
netclass_flag + pin-swaps s-expression round-trip.
Smoke checks in `scripts/kicad-smoke.ts` (slice-38).
