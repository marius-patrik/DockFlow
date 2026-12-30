# CAD dress-up depth: fillet + chamfer (parity §4, slice 29)

Contract for the Fusion 360 §4 dress-up boxes. No new dependencies;
the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry authority and
`packages/client/src/lib/cad/dress-up.ts` is the pure catalogue/resolution engine
shared by panel, server procedures (auto-MCP) and tests. Stacked on
slice 28 (hole/thread); merging the tip lands 26+27+28+29.

## Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid)

`CadFilletFeature` gains:

- `mode`: `constant | variable | chord | face | full-round`
  (absent = constant, the legacy behaviour).
- `radiusEnd`: end radius for `variable` (linear law start → end).
- `stations`: `[{ at, radius }]` variable-radius stations along the
  edge, `at` in 0..1; sorted, deduped and clamped by the engine;
  when present they override the linear law.
- `chordLength` + `dihedralDeg` (default 90): `chord` mode resolves
  the radius from the chord between tangent points,
  `r = chord / (2·cos(dihedral/2))`.
- `faceSet`: `top | bottom | side` for `face` / `full-round` —
  edges adjacent to faces of that set are filleted (rolling ball);
  `full-round` additionally rounds the opposite rim so the middle
  face is fully consumed where geometry allows.
- `cornerSetback`: 0..0.45 fraction of edge length at each end over
  which the radius tapers to `setbackRadius` (default 25% of the
  main radius) — corner blend/setback at three-edge corners,
  realised as a station law.
- `tangentChain`: expand the edge selection along tangent-continuous
  edges (shared vertex + tangent direction) before dressing.
- `continuity`: `tangent | curvature` (G1/G2, OCCT `SetContinuity`).

`CadChamferFeature` gains:

- `mode`: `equal | two-distance | distance-angle` (absent = equal,
  or two-distance when legacy `distance2` is set).
- `angleDeg`: for `distance-angle`, resolved to the second distance
  `d2 = d·tan(angle)` by the engine; `flip` swaps the two distances.
- `tangentChain`: as fillet.

## Engine (`packages/client/src/lib/cad/dress-up.ts`)

- `dressUpCatalogue()`: fillet/chamfer modes, edge selectors, face
  sets, continuity options as data for panel/MCP.
- `resolveFillet(feature)`: effective mode, station law (constant /
  linear / stations / setback taper merged), chord→radius, warnings
  (junk stations dropped, radius ≤ 0, setback out of range,
  full-round without face set defaults to top).
- `resolveChamfer(feature)`: effective distances + angle, flip,
  warnings (angle outside 1..89, distance ≤ 0).
- `radiusAtStation(law, at)`: interpolated radius for readouts/tests.
- Junk-tolerant throughout: non-finite numbers fall back, never throw.

## Kernel (`packages/server/src/cad/kernel.py`)

- Edge selection gains tangent-chain expansion: adjacency through
  shared vertices where end tangents are parallel (smooth chain),
  iterated to fixpoint.
- Face-set selection: edges adjacent to planar faces whose normal
  matches the set (top +Z, bottom −Z, side horizontal normal);
  full-round = face set + opposite rim.
- Fillet: constant `Add(r, edge)`, variable `Add(r1, r2, edge)`,
  stations/setback `Add(Array1_gp_Pnt2d, edge)` law, continuity via
  `SetContinuity` (GeomAbs_C1/C2) before Build.
- Chamfer: equal `Add(d, edge)`, two-distance / distance-angle
  resolved distances `Add(d1, d2, edge)` (flip swaps).
- Failure keeps the previous body + feature error state (existing
  timeline rule).

## Server (auto-MCP, `cad.dressUp.*`)

- `catalogue`, `resolveFillet`, `resolveChamfer` (feature →
  resolved law/distances + warnings). Feature zod schemas in
  `cad-input.ts` accept the new optional fields; recompute passes
  them through to the kernel unchanged (kernel re-derives the law
  from the same fields, TS engine is the readout authority).

## Panel

Fillet & chamfer section in the CAD sidebar: mode selects, radius /
end radius / chord / setback / continuity / face-set / tangent-chain
controls, chamfer mode + angle + flip, resolved-law readout
(radius at 0/50/100%), add fillet / add chamfer buttons. EN/CS/SK.

## Parity flips (§4)

Fillet constant + edge chain, variable radius stations, chord-length,
face fillet, full-round, corner blend/setback, chamfer
distance-distance / distance-angle / two distances, chamfer tangent
propagation. Honest partials annotated in parity: face/full-round
selection is by face set (top/bottom/side), not click-picked face
sets; setback is a radius-law taper, not a true three-face corner
patch; distance-angle resolves through the two-distance kernel path
(face orientation follows the edge's first face).
