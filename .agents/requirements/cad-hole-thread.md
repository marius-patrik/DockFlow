# CAD hole + thread depth — contract (Fusion parity §4, slice 28) <!-- req:cad-hole-thread-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:cad-hole-thread-0002 -->
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §4. No new dependencies;
the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry authority and
`plugins/cad/functions/hole-thread.ts` is the pure catalogue/resolution engine
shared by panel, server procedures (auto-MCP) and tests.

## Model (`plugins/cad/functions/cad-types.ts`, all optional — old saves valid) <!-- req:cad-hole-thread-0003 -->

`CadHoleFeature` gains: <!-- req:cad-hole-thread-0004 -->

- `fit`: `none | clearance | tapped | threaded` — how `diameter` is <!-- req:cad-hole-thread-0005 -->
  derived. `clearance` uses the standard's clearance table for the
  nominal size; `tapped` cuts the tap-drill diameter; `threaded`
  cuts the thread minor diameter and (modelled) the helical thread.
- `thread`: `{ standard, size, class?, handedness?, modelled? }` <!-- req:cad-hole-thread-0006 -->
  where standard is `iso-metric | unc | unf | bsp | npt`, size is the
  catalogue designation (`M6`, `1/4-20`, `G1/4`, `1/4 NPT`, …).
- `depthType`: `distance | through-all | to-object` (`throughAll` <!-- req:cad-hole-thread-0007 -->
  legacy flag still honoured; `to-object` stops at `targetZ`).
- `placements`: extra `[x, y]` centres (sketch-point placement); the <!-- req:cad-hole-thread-0008 -->
  legacy `position` is always the first centre.
- `concentric`: `{ centre: [x, y], radius }` — centres resolved on a <!-- req:cad-hole-thread-0009 -->
  reference circle (concentric placement), count from `placements`
  length or 1.

New `CadThreadFeature` (`kind: 'thread'`): applies a thread to the <!-- req:cad-hole-thread-0010 -->
vertical cylindrical surface at `position` — `mode: cosmetic |
modelled`, `internal: boolean`, `thread` spec as above,
`lengthType: full | partial`, `length`, `offset` from the top face.
Cosmetic records the callout and leaves geometry untouched; modelled
sweeps a triangular helical profile (cut internal, fuse external).

## Engine (`plugins/cad/functions/hole-thread.ts`) <!-- req:cad-hole-thread-0011 -->

- `THREAD_CATALOGUE`: per standard, sizes with nominal diameter, <!-- req:cad-hole-thread-0012 -->
  pitch (mm), tap-drill, clearance close/normal/free, minor diameter.
  ISO metric coarse M2–M24, UNC/UNF common sizes, BSP (G) parallel,
  NPT tapered (taper noted, modelled as straight minor + callout).
- `resolveThread(spec)`: junk-tolerant lookup → nominal/pitch/minor/ <!-- req:cad-hole-thread-0013 -->
  tap-drill/clearance diameters, class tolerance note, handedness.
- `resolveHole(feature)`: effective cut diameter + centres + depth <!-- req:cad-hole-thread-0014 -->
  verdict from fit/depthType/placements/concentric; warnings for
  unknown size, class/standard mismatch, partial length > depth.
- `threadCallout(spec, opts)`: drawing callout string <!-- req:cad-hole-thread-0015 -->
  (`M6×1.0-6H ↧10`, `1/4-20 UNC-2B`, `G1/4`, `1/4-18 NPT`).
- `holeThreadCatalogue()`: standards, fits, depth types, placements <!-- req:cad-hole-thread-0016 -->
  as data for panel/MCP.

## Kernel (`packages/server/src/cad/kernel.py`) <!-- req:cad-hole-thread-0017 -->

- `hole_tool` → one tool per resolved centre; fit diameters resolved <!-- req:cad-hole-thread-0018 -->
  in TS before recompute (server stamps `resolvedDiameter` +
  `resolvedCentres` + `resolvedDepth` onto the feature copy sent to
  the kernel, so the kernel stays table-free).
- `thread` feature: cosmetic = identity; modelled = helical sweep of <!-- req:cad-hole-thread-0019 -->
  a triangular profile at pitch over length/offset, handedness flips
  helix direction, internal cuts / external fuses. Length capped by
  body height; failure records feature error, body kept.

## Server (auto-MCP, `cad.holeThread.*`) <!-- req:cad-hole-thread-0020 -->

- `catalogue`, `resolve` (thread spec → dimensions + callout), <!-- req:cad-hole-thread-0021 -->
  `holePlan` (hole feature → resolved centres/diameter/depth +
  warnings). Recompute path stamps resolved fields for hole/thread
  features before sending the design to the kernel.

## Panel <!-- req:cad-hole-thread-0022 -->

Hole & thread section in the CAD sidebar: fit/standard/size/class/ <!-- req:cad-hole-thread-0023 -->
handedness selects, depth type, placement mode (face point / sketch
points list / concentric), thread mode + length/offset, callout
readout, add hole / add thread buttons. EN/CS/SK.

- [x] Hole & thread controls share the inspector layout: registered inspector spacing/label variables, minmax(0,1fr) field grid with wrapping captions, default-size selects matching numeric-field height and input radius, action buttons at the input radius with the primary action following the accent variable, no native select and no clipping in the narrow sidebar. <!-- req:cad-hole-thread-0033 -->

## Preserved contract detail (former plan: cad-hole-thread.md; disposition: preserved) <!-- req:cad-hole-thread-0024 -->

Contract detail from the former plan that the rows above do not carry <!-- req:cad-hole-thread-0025 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### CAD hole + thread depth (parity §4, slice 28) <!-- req:cad-hole-thread-0026 -->

Contract for the Fusion 360 §4 hole/thread boxes. No new dependencies; <!-- req:cad-hole-thread-0027 -->

`packages/client/src/lib/cad/hole-thread.ts` is the pure catalogue/resolution engine <!-- req:cad-hole-thread-0028 -->

### Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid) <!-- req:cad-hole-thread-0029 -->

### Engine (`packages/client/src/lib/cad/hole-thread.ts`) <!-- req:cad-hole-thread-0030 -->

### Parity flips (§4) <!-- req:cad-hole-thread-0031 -->

Hole types+placement, clearance/tapped/threaded, depth types, <!-- req:cad-hole-thread-0032 -->
cosmetic vs modelled, standards/pitch/class/handedness,
full/partial length + offset. Honest partials: NPT taper is
callout-only (straight modelled minor), thread class is a tolerance
note not a modelled allowance, face-point placement is numeric XY on
the top plane (no click-to-place on arbitrary faces yet).
