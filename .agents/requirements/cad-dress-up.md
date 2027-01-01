# CAD dress-up depth: fillet + chamfer — contract (Fusion parity §4, slice 29) <!-- req:cad-dress-up-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:cad-dress-up-0002 -->
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §4. No new dependencies;
the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry authority and
`plugins/cad/functions/dress-up.ts` is the pure catalogue/resolution engine
shared by panel, server procedures (auto-MCP) and tests.

## Model (`plugins/cad/functions/cad-types.ts`, all optional — old saves valid) <!-- req:cad-dress-up-0003 -->

`CadFilletFeature` gains: <!-- req:cad-dress-up-0004 -->

- `mode`: `constant | variable | chord | face | full-round` <!-- req:cad-dress-up-0005 -->
  (absent = constant, the legacy behaviour).
- `radiusEnd`: end radius for `variable` (linear law start → end). <!-- req:cad-dress-up-0006 -->
- `stations`: `[{ at, radius }]` variable-radius stations along the <!-- req:cad-dress-up-0007 -->
  edge, `at` in 0..1; sorted, deduped and clamped by the engine;
  when present they override the linear law.
- `chordLength` + `dihedralDeg` (default 90): `chord` mode resolves <!-- req:cad-dress-up-0008 -->
  the radius from the chord between tangent points,
  `r = chord / (2·cos(dihedral/2))`.
- `faceSet`: `top | bottom | side` for `face` / `full-round` — <!-- req:cad-dress-up-0009 -->
  edges adjacent to faces of that set are filleted (rolling ball);
  `full-round` additionally rounds the opposite rim so the middle
  face is fully consumed where geometry allows.
- `cornerSetback`: 0..0.45 fraction of edge length at each end over <!-- req:cad-dress-up-0010 -->
  which the radius tapers to `setbackRadius` (default 25% of the
  main radius) — corner blend/setback at three-edge corners,
  realised as a station law.
- `tangentChain`: expand the edge selection along tangent-continuous <!-- req:cad-dress-up-0011 -->
  edges (shared vertex + tangent direction) before dressing.
- `continuity`: `tangent | curvature` (G1/G2, OCCT `SetContinuity`). <!-- req:cad-dress-up-0012 -->

`CadChamferFeature` gains: <!-- req:cad-dress-up-0013 -->

- `mode`: `equal | two-distance | distance-angle` (absent = equal, <!-- req:cad-dress-up-0014 -->
  or two-distance when legacy `distance2` is set).
- `angleDeg`: for `distance-angle`, resolved to the second distance <!-- req:cad-dress-up-0015 -->
  `d2 = d·tan(angle)` by the engine; `flip` swaps the two distances.
- `tangentChain`: as fillet. <!-- req:cad-dress-up-0016 -->

## Engine (`plugins/cad/functions/dress-up.ts`) <!-- req:cad-dress-up-0017 -->

- `dressUpCatalogue()`: fillet/chamfer modes, edge selectors, face <!-- req:cad-dress-up-0018 -->
  sets, continuity options as data for panel/MCP.
- `resolveFillet(feature)`: effective mode, station law (constant / <!-- req:cad-dress-up-0019 -->
  linear / stations / setback taper merged), chord→radius, warnings
  (junk stations dropped, radius ≤ 0, setback out of range,
  full-round without face set defaults to top).
- `resolveChamfer(feature)`: effective distances + angle, flip, <!-- req:cad-dress-up-0020 -->
  warnings (angle outside 1..89, distance ≤ 0).
- `radiusAtStation(law, at)`: interpolated radius for readouts/tests. <!-- req:cad-dress-up-0021 -->
- Junk-tolerant throughout: non-finite numbers fall back, never throw. <!-- req:cad-dress-up-0022 -->

## Kernel (`packages/server/src/cad/kernel.py`) <!-- req:cad-dress-up-0023 -->

- Edge selection gains tangent-chain expansion: adjacency through <!-- req:cad-dress-up-0024 -->
  shared vertices where end tangents are parallel (smooth chain),
  iterated to fixpoint.
- Face-set selection: edges adjacent to planar faces whose normal <!-- req:cad-dress-up-0025 -->
  matches the set (top +Z, bottom −Z, side horizontal normal);
  full-round = face set + opposite rim.
- Fillet: constant `Add(r, edge)`, variable `Add(r1, r2, edge)`, <!-- req:cad-dress-up-0026 -->
  stations/setback `Add(Array1_gp_Pnt2d, edge)` law, continuity via
  `SetContinuity` (GeomAbs_C1/C2) before Build.
- Chamfer: equal `Add(d, edge)`, two-distance / distance-angle <!-- req:cad-dress-up-0027 -->
  resolved distances `Add(d1, d2, edge)` (flip swaps).
- Failure keeps the previous body + feature error state (existing <!-- req:cad-dress-up-0028 -->
  timeline rule).

## Server (auto-MCP, `cad.dressUp.*`) <!-- req:cad-dress-up-0029 -->

- `catalogue`, `resolveFillet`, `resolveChamfer` (feature → <!-- req:cad-dress-up-0030 -->
  resolved law/distances + warnings). Feature zod schemas in
  `cad-input.ts` accept the new optional fields; recompute passes
  them through to the kernel unchanged (kernel re-derives the law
  from the same fields, TS engine is the readout authority).

## Panel <!-- req:cad-dress-up-0031 -->

Fillet & chamfer section in the CAD sidebar: mode selects, radius / <!-- req:cad-dress-up-0032 -->
end radius / chord / setback / continuity / face-set / tangent-chain
controls, chamfer mode + angle + flip, resolved-law readout
(radius at 0/50/100%), add fillet / add chamfer buttons. EN/CS/SK.

- [x] Fillet & chamfer controls share the inspector layout: registered inspector spacing/label variables, minmax(0,1fr) field grid with wrapping captions, default-size selects matching numeric-field height and input radius, action buttons at the input radius with the primary action and checked checkboxes following the accent variable, no native select/checkbox and no clipping in the narrow sidebar. <!-- req:cad-dress-up-0042 -->

## Preserved contract detail (former plan: cad-dress-up.md; disposition: preserved) <!-- req:cad-dress-up-0033 -->

Contract detail from the former plan that the rows above do not carry <!-- req:cad-dress-up-0034 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### CAD dress-up depth: fillet + chamfer (parity §4, slice 29) <!-- req:cad-dress-up-0035 -->

Contract for the Fusion 360 §4 dress-up boxes. No new dependencies; <!-- req:cad-dress-up-0036 -->

`packages/client/src/lib/cad/dress-up.ts` is the pure catalogue/resolution engine <!-- req:cad-dress-up-0037 -->
shared by panel, server procedures (auto-MCP) and tests. Stacked on
slice 28 (hole/thread); merging the tip lands 26+27+28+29.

### Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid) <!-- req:cad-dress-up-0038 -->

### Engine (`packages/client/src/lib/cad/dress-up.ts`) <!-- req:cad-dress-up-0039 -->

### Parity flips (§4) <!-- req:cad-dress-up-0040 -->

Fillet constant + edge chain, variable radius stations, chord-length, <!-- req:cad-dress-up-0041 -->
face fillet, full-round, corner blend/setback, chamfer
distance-distance / distance-angle / two distances, chamfer tangent
propagation. Honest partials annotated in parity: face/full-round
selection is by face set (top/bottom/side), not click-picked face
sets; setback is a radius-law taper, not a true three-face corner
patch; distance-angle resolves through the two-distance kernel path
(face orientation follows the edge's first face).
