# CAD hole + thread depth (parity §4, slice 28)

Contract for the Fusion 360 §4 hole/thread boxes. No new dependencies;
the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry authority and
`packages/client/src/lib/cad/hole-thread.ts` is the pure catalogue/resolution engine
shared by panel, server procedures (auto-MCP) and tests.

## Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid)

`CadHoleFeature` gains:

- `fit`: `none | clearance | tapped | threaded` — how `diameter` is
  derived. `clearance` uses the standard's clearance table for the
  nominal size; `tapped` cuts the tap-drill diameter; `threaded`
  cuts the thread minor diameter and (modelled) the helical thread.
- `thread`: `{ standard, size, class?, handedness?, modelled? }`
  where standard is `iso-metric | unc | unf | bsp | npt`, size is the
  catalogue designation (`M6`, `1/4-20`, `G1/4`, `1/4 NPT`, …).
- `depthType`: `distance | through-all | to-object` (`throughAll`
  legacy flag still honoured; `to-object` stops at `targetZ`).
- `placements`: extra `[x, y]` centres (sketch-point placement); the
  legacy `position` is always the first centre.
- `concentric`: `{ centre: [x, y], radius }` — centres resolved on a
  reference circle (concentric placement), count from `placements`
  length or 1.

New `CadThreadFeature` (`kind: 'thread'`): applies a thread to the
vertical cylindrical surface at `position` — `mode: cosmetic |
modelled`, `internal: boolean`, `thread` spec as above,
`lengthType: full | partial`, `length`, `offset` from the top face.
Cosmetic records the callout and leaves geometry untouched; modelled
sweeps a triangular helical profile (cut internal, fuse external).

## Engine (`packages/client/src/lib/cad/hole-thread.ts`)

- `THREAD_CATALOGUE`: per standard, sizes with nominal diameter,
  pitch (mm), tap-drill, clearance close/normal/free, minor diameter.
  ISO metric coarse M2–M24, UNC/UNF common sizes, BSP (G) parallel,
  NPT tapered (taper noted, modelled as straight minor + callout).
- `resolveThread(spec)`: junk-tolerant lookup → nominal/pitch/minor/
  tap-drill/clearance diameters, class tolerance note, handedness.
- `resolveHole(feature)`: effective cut diameter + centres + depth
  verdict from fit/depthType/placements/concentric; warnings for
  unknown size, class/standard mismatch, partial length > depth.
- `threadCallout(spec, opts)`: drawing callout string
  (`M6×1.0-6H ↧10`, `1/4-20 UNC-2B`, `G1/4`, `1/4-18 NPT`).
- `holeThreadCatalogue()`: standards, fits, depth types, placements
  as data for panel/MCP.

## Kernel (`packages/server/src/cad/kernel.py`)

- `hole_tool` → one tool per resolved centre; fit diameters resolved
  in TS before recompute (server stamps `resolvedDiameter` +
  `resolvedCentres` + `resolvedDepth` onto the feature copy sent to
  the kernel, so the kernel stays table-free).
- `thread` feature: cosmetic = identity; modelled = helical sweep of
  a triangular profile at pitch over length/offset, handedness flips
  helix direction, internal cuts / external fuses. Length capped by
  body height; failure records feature error, body kept.

## Server (auto-MCP, `cad.holeThread.*`)

- `catalogue`, `resolve` (thread spec → dimensions + callout),
  `holePlan` (hole feature → resolved centres/diameter/depth +
  warnings). Recompute path stamps resolved fields for hole/thread
  features before sending the design to the kernel.

## Panel

Hole & thread section in the CAD sidebar: fit/standard/size/class/
handedness selects, depth type, placement mode (face point / sketch
points list / concentric), thread mode + length/offset, callout
readout, add hole / add thread buttons. EN/CS/SK.

## Parity flips (§4)

Hole types+placement, clearance/tapped/threaded, depth types,
cosmetic vs modelled, standards/pitch/class/handedness,
full/partial length + offset. Honest partials: NPT taper is
callout-only (straight modelled minor), thread class is a tolerance
note not a modelled allowance, face-point placement is numeric XY on
the top plane (no click-to-place on arbitrary faces yet).
