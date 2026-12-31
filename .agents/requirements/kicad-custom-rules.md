# KiCad custom design rules (`.kicad_dru`) — slice 35 contract <!-- req:kicad-custom-rules-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:kicad-custom-rules-0002 -->

## Model <!-- req:kicad-custom-rules-0003 -->

The rule file text lives on the board design setup as <!-- req:kicad-custom-rules-0004 -->
`BoardDesignSetup.customRules?: string` (absent = no custom rules;
old saves stay valid). The text is the source of truth — exactly the
`.kicad_dru` file KiCad keeps beside the project — so import/export
is the text itself, and the editor edits text, never a parallel AST
store.

<!-- req:kicad-custom-rules-0005 -->

```lisp
(version 1)
(rule "HV clearance"
  (condition "A.NetClass == 'HV' && B.NetClass == 'LV'")
  (constraint clearance (min 1mm))
  (constraint creepage (min 2mm)))
(rule "wide power tracks"
  (condition "A.NetClass == 'Power' && A.Type == 'track'")
  (constraint track_width (min 0.5mm) (opt 0.8mm)))
```

## Engine (`packages/client/src/lib/kicad/custom-rules.ts`, pure) <!-- req:kicad-custom-rules-0006 -->

- `parseCustomRules(text)` → `{ version, rules, errors }`. Errors <!-- req:kicad-custom-rules-0007 -->
  carry line/column and never throw: unknown constraint kinds,
  malformed conditions, bad units, duplicate rule names, missing
  condition/constraint are all reported; well-formed rules still
  parse. `#` comments and KiCad's s-expression shape are honoured.
- `serializeCustomRules(rules)` → canonical `.kicad_dru` text; <!-- req:kicad-custom-rules-0008 -->
  parse∘serialize is a fixed point on rule content.
- Constraint catalogue (`CUSTOM_RULE_CONSTRAINTS`): clearance, <!-- req:kicad-custom-rules-0009 -->
  creepage, track_width, via_diameter, via_hole, via_count, hole_size,
  hole_clearance, edge_clearance, silk_clearance,
  courtyard_clearance, diff_pair_gap, diff_pair_uncoupled, length,
  skew, zone_connection, annular_width, hole_to_hole,
  physical_clearance, physical_hole_clearance, text_height,
  text_thickness, thermal_relief_gap, thermal_spoke_width,
  min_resolved_spokes, disallow.
  courtyard_clearance, diff_pair_gap, length, skew, zone_connection,
  annular_width, hole_to_hole, physical_clearance,
  physical_hole_clearance, text_height, text_thickness,
  thermal_relief_gap, thermal_spoke_width, min_resolved_spokes,
  disallow, track_angle, track_segment_length.
  Each declares its value shape: length min/opt/max (mm, unit
  suffixes mm/mil/in parsed), count min/max, angle min/max (bare degrees 0–180,
  straight = 180; a `deg` suffix is accepted and normalised away),
  or enum
  (`zone_connection`: solid/thermal/none/thru-hole-thermal).
- Condition language: `A.`/`B.` item properties — `Net`/`NetName`, <!-- req:kicad-custom-rules-0010 -->
  `NetClass`, `Layer`, `Type` (track/via/pad/zone/footprint/graphic/text/hole),
  `Reference`, `Value`, `Width`, `Hole_Size`, `Diameter` — string
  and numeric literals, property-to-property comparisons
  (`A.Net != B.Net`, `A.Width > B.Width`; numeric/string type
  mismatch is a parse error), wildcard string equality (`*`/`?`,
  case-insensitive, e.g. `A.NetName == 'USB*'`), `== != < <= > >=`,
  `&& || !`, parentheses, and functions `A.inNetClass('HV')`
  (alias `hasNetclass`), `A.existsOnLayer('F.Cu')`,
  `A.memberOf('group')` (footprint reference prefix group),
  `A.memberOfFootprint('U1*')` (reference wildcard),
  `A.intersectsCourtyard('U1')` / `A.intersectsArea('name')`
  (aliases `insideCourtyard`/`insideArea`; resolved against board
  geometry when a board is supplied).
  Unknown properties/functions are parse errors, not silent false.
- Item descriptors (`RuleItem`): `{ type, net, netClass, layer, <!-- req:kicad-custom-rules-0011 -->
  reference, value, widthMm, holeMm, diameterMm, x, y }` — built
  from board tracks/vias/pads/zones/footprints/graphics by
  `boardRuleItems(board, setup)`, or supplied directly by the
  tester/API.
- Resolution: rules apply in file order; for one constraint kind <!-- req:kicad-custom-rules-0012 -->
  the last matching rule wins field-wise (min/opt/max merge), and
  the tester reports every matching rule plus the winner per kind.
  `resolveCustomConstraints(rules, a, b?, board?)` returns the
  merged constraint set with provenance (rule name per kind).
- DRC integration (`runDrcFull`): when `setup.customRules` parses <!-- req:kicad-custom-rules-0013 -->
  with rules, clearance/creepage raise the required gap for
  matching track/pad pairs, track_width min/max, via_diameter
  min/max, hole_size min/max, edge_clearance, silk_clearance,
  courtyard_clearance (footprint courtyard bbox gap), diff_pair_gap
  (minimum gap between the pair's tracks), length min/max and skew
  max per net/pair, via_count max per net, via_hole min/max on via
  drills only (pad drills exempt), diff_pair_uncoupled max per pair
  side (segment-granular: a segment is coupled when a same-layer
  partner segment runs within the resolved diff_pair_gap opt/min or
  the net-class gap; stated in the marker), and zone_connection
  style per zone are checked as `custom_rule` markers naming the
  max per net/pair, via_count max per net, and zone_connection
  style per zone, track_segment_length min/max per segment, and
  track_angle min/max at junctions where two same-net, same-layer
  segments share an endpoint (mid-segment T/crossing junctions are
  not angle-checked) are checked as `custom_rule` markers naming the
  rule. Creepage is measured as the straight surface gap (the same
  geometry as clearance) — stated in the marker, never faked as a
  routed surface path.

## Server (`kicad.setup.*`, auto-MCP) <!-- req:kicad-custom-rules-0014 -->

- `customRulesCatalogue` — constraint kinds, condition properties <!-- req:kicad-custom-rules-0015 -->
  and functions, example file.
- `customRulesParse` — text → rules + errors (editor validation). <!-- req:kicad-custom-rules-0016 -->
- `customRulesTest` — text + item A (+ optional B, optional board) <!-- req:kicad-custom-rules-0017 -->
  → matching rules, merged constraints with provenance.
- `customRulesResolve` — setup + net pair → effective clearance <!-- req:kicad-custom-rules-0018 -->
  including custom rules (what routing/DRC will demand).
- `setupInput.customRules` carries the text through every setup <!-- req:kicad-custom-rules-0019 -->
  procedure; `kicad.setup.drc` enforces it.

## Panel <!-- req:kicad-custom-rules-0020 -->

Board Setup section gains a **Custom rules** editor: monospace <!-- req:kicad-custom-rules-0021 -->
textarea with a syntax-highlighted preview (keywords, strings,
numbers, comments), live error list with line numbers, constraint
catalogue readout, import/export of the `.kicad_dru` text
(download + paste), and a rule tester (item A/B type/net/net-class/
layer fields → matching rules + winning constraints). Strings
EN/CS/SK under `kicadRules.*`. No profile special cases; the
editor is ordinary panel content, tools stay in the titlebar.

## Verification <!-- req:kicad-custom-rules-0022 -->

- `.dev/tests/unit/kicad-custom-rules.test.ts`: parse/serialize <!-- req:kicad-custom-rules-0023 -->
  round-trip, error reporting, condition evaluation (operators,
  functions, precedence), resolution order/provenance, DRC
  enforcement per constraint kind.
- `.dev/scripts/kicad-smoke.ts` slice-35 checks + MCP tool names. <!-- req:kicad-custom-rules-0024 -->
- Biome clean on touched files; bun-build panel + server. <!-- req:kicad-custom-rules-0025 -->
