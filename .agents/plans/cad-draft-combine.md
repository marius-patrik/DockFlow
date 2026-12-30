# CAD draft / combine / move / align depth (parity §4, slice 31)

Contract for the Fusion 360 §4 dress-up/modify remainder. No new
dependencies; OCCT kernel (`packages/server/src/cad/kernel.py`) stays geometry
authority, `packages/client/src/lib/cad/modify.ts` is the pure catalogue/resolution
engine shared by panel, `cad.modify.*` procedures (auto-MCP) and
tests. Basic draft (vertical faces, +Z pull, base parting plane) and
move (translate/rotate/copy) already landed; this slice completes
the section boxes below.

## Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid)

- `CadDraftFeature` gains `pullAxis: x|y|z` (default z), `flip`
  (reverse pull direction), `partingOffset` (neutral/parting plane
  coordinate along the pull axis; default bbox minimum on that
  axis), `split` (split-face draft: body split at the parting
  plane, each side drafted in opposite directions from it, fused
  back — both directions from the parting line), `angle2`
  (second-side angle for split, default = angle).
- `CadMoveFeature` gains `fromPoint`/`toPoint` (point-to-point:
  translation = to − from, wins over `translation`) and
  `rotationPoint` (centre of the rotation, default origin).
- New `CadCombineFeature` (`kind: 'combine'`): boolean
  `operation: join|cut|intersect` against a tool body described as
  a primitive (`toolShape/toolSize/toolOrigin`, same size semantics
  as primitives) with `keepTool` — kept tool remains as a separate
  solid in a compound alongside the result.
- New `CadAlignFeature` (`kind: 'align'`): `axis`, `face:
  min|max|centre`, `target` coordinate — translates the body so
  that bbox face/centre on the axis sits at the target
  (face-to-plane / centre alignment; axis alignment via the
  centre mode on two axes).

## Engine (`packages/client/src/lib/cad/modify.ts`)

- `modifyCatalogue()`: pull axes, combine operations, tool shapes,
  align faces as data.
- `resolveDraft(feature, bbox?)`: effective pull direction vector,
  parting coordinate, side angles, warnings (zero/oversize angle,
  parting outside bbox).
- `resolveMove(feature)`: effective translation (point-to-point
  wins), rotation axis/angle/point, copy flag.
- `resolveAlign(feature, bbox)`: translation vector that lands the
  chosen face/centre on the target.
- `resolveCombine(feature)`: operation, keep-tool, tool volume
  estimate (analytic per primitive shape).
  Junk-tolerant, never throws.

## Kernel

- Draft: pull axis/flip, neutral plane at parting offset, side
  faces = planar faces perpendicular-ish to pull (normal ⊥ pull);
  split mode halves the body at the parting plane (half-space
  common/cut), drafts each half with opposite sign about the
  parting plane, fuses.
- Move: point-to-point translation, rotation about a point.
- Combine: boolean vs primitive tool; keepTool returns a compound
  of result + tool.
- Align: bbox-driven translation.

## Server (auto-MCP, `cad.modify.*`)

`catalogue`, `resolveDraft`, `resolveMove`, `resolveAlign`,
`resolveCombine`. Feature zod schemas accept the new fields/kinds.

## Panel

Draft & modify section: draft angle/pull axis/parting/split,
combine operation/tool/keep-tool, move point-to-point, align
axis/face/target; readouts from the shared engine. EN/CS/SK.

## Parity flips (§4)

Draft about plane/edge + parting line, split-face draft, combine
join/cut/intersect + keep-tool, move/copy point-to-point, align
face-to-plane/axis. Honest partials: draft faces are the planar
side-face set (click-picked faces pending), parting edge is the
parting plane (edge-picked neutral pending), combine tool is a
primitive body (named second body pending multi-body), align is
bbox face/centre (click-picked face pairs pending), free-drag
triad pending.
