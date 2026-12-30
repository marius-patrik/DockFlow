# KiCad custom design rules (`.kicad_dru`) — slice 35 contract

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist.

## Model

The rule file text lives on the board design setup as
`BoardDesignSetup.customRules?: string` (absent = no custom rules;
old saves stay valid). The text is the source of truth — exactly the
`.kicad_dru` file KiCad keeps beside the project — so import/export
is the text itself, and the editor edits text, never a parallel AST
store.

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

## Engine (`packages/client/src/lib/kicad/custom-rules.ts`, pure)

- `parseCustomRules(text)` → `{ version, rules, errors }`. Errors
  carry line/column and never throw: unknown constraint kinds,
  malformed conditions, bad units, duplicate rule names, missing
  condition/constraint are all reported; well-formed rules still
  parse. `#` comments and KiCad's s-expression shape are honoured.
- `serializeCustomRules(rules)` → canonical `.kicad_dru` text;
  parse∘serialize is a fixed point on rule content.
- Constraint catalogue (`CUSTOM_RULE_CONSTRAINTS`): clearance,
  creepage, track_width, via_diameter, via_count, hole_size,
  hole_clearance, edge_clearance, silk_clearance,
  courtyard_clearance, diff_pair_gap, length, skew, zone_connection.
  Each declares its value shape: length min/opt/max (mm, unit
  suffixes mm/mil/in parsed), count min/max, or enum
  (`zone_connection`: solid/thermal/none/thru-hole-thermal).
- Condition language: `A.`/`B.` item properties — `Net`/`NetName`,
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
- Item descriptors (`RuleItem`): `{ type, net, netClass, layer,
  reference, value, widthMm, holeMm, diameterMm, x, y }` — built
  from board tracks/vias/pads/zones/footprints/graphics by
  `boardRuleItems(board, setup)`, or supplied directly by the
  tester/API.
- Resolution: rules apply in file order; for one constraint kind
  the last matching rule wins field-wise (min/opt/max merge), and
  the tester reports every matching rule plus the winner per kind.
  `resolveCustomConstraints(rules, a, b?, board?)` returns the
  merged constraint set with provenance (rule name per kind).
- DRC integration (`runDrcFull`): when `setup.customRules` parses
  with rules, clearance/creepage raise the required gap for
  matching track/pad pairs, track_width min/max, via_diameter
  min/max, hole_size min/max, edge_clearance, silk_clearance,
  courtyard_clearance (footprint courtyard bbox gap), diff_pair_gap
  (minimum gap between the pair's tracks), length min/max and skew
  max per net/pair, via_count max per net, and zone_connection
  style per zone are checked as `custom_rule` markers naming the
  rule. Creepage is measured as the straight surface gap (the same
  geometry as clearance) — stated in the marker, never faked as a
  routed surface path.

## Server (`kicad.setup.*`, auto-MCP)

- `customRulesCatalogue` — constraint kinds, condition properties
  and functions, example file.
- `customRulesParse` — text → rules + errors (editor validation).
- `customRulesTest` — text + item A (+ optional B, optional board)
  → matching rules, merged constraints with provenance.
- `customRulesResolve` — setup + net pair → effective clearance
  including custom rules (what routing/DRC will demand).
- `setupInput.customRules` carries the text through every setup
  procedure; `kicad.setup.drc` enforces it.

## Panel

Board Setup section gains a **Custom rules** editor: monospace
textarea with a syntax-highlighted preview (keywords, strings,
numbers, comments), live error list with line numbers, constraint
catalogue readout, import/export of the `.kicad_dru` text
(download + paste), and a rule tester (item A/B type/net/net-class/
layer fields → matching rules + winning constraints). Strings
EN/CS/SK under `kicadRules.*`. No profile special cases; the
editor is ordinary panel content, tools stay in the titlebar.

## Verification

- `.dev/tests/unit/kicad-custom-rules.test.ts`: parse/serialize
  round-trip, error reporting, condition evaluation (operators,
  functions, precedence), resolution order/provenance, DRC
  enforcement per constraint kind.
- `.dev/scripts/kicad-smoke.ts` slice-35 checks + MCP tool names.
- Biome clean on touched files; bun-build panel + server.
