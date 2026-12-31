# CAD draft / combine / move / align depth — contract (Fusion parity §4, slice 31) <!-- req:cad-draft-combine-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:cad-draft-combine-0002 -->
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §4. No new dependencies;
the OCCT kernel (`packages/server/src/cad/kernel.py`) stays geometry
authority, `packages/client/src/lib/cad/modify.ts` is the pure catalogue/resolution
engine shared by panel, `cad.modify.*` procedures (auto-MCP) and
tests. Basic draft (vertical faces, +Z pull, base parting plane) and
move (translate/rotate/copy) are the base this depth completes.

## Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid) <!-- req:cad-draft-combine-0003 -->

- `CadDraftFeature` gains `pullAxis: x|y|z` (default z), `flip` <!-- req:cad-draft-combine-0004 -->
  (reverse pull direction), `partingOffset` (neutral/parting plane
  coordinate along the pull axis; default bbox minimum on that
  axis), `split` (split-face draft: body split at the parting
  plane, each side drafted in opposite directions from it, fused
  back — both directions from the parting line), `angle2`
  (second-side angle for split, default = angle).
- `CadMoveFeature` gains `fromPoint`/`toPoint` (point-to-point: <!-- req:cad-draft-combine-0005 -->
  translation = to − from, wins over `translation`) and
  `rotationPoint` (centre of the rotation, default origin).
- New `CadCombineFeature` (`kind: 'combine'`): boolean <!-- req:cad-draft-combine-0006 -->
  `operation: join|cut|intersect` against a tool body described as
  a primitive (`toolShape/toolSize/toolOrigin`, same size semantics
  as primitives) with `keepTool` — kept tool remains as a separate
  solid in a compound alongside the result.
- New `CadAlignFeature` (`kind: 'align'`): `axis`, `face: <!-- req:cad-draft-combine-0007 -->
  min|max|centre`, `target` coordinate — translates the body so
  that bbox face/centre on the axis sits at the target
  (face-to-plane / centre alignment; axis alignment via the
  centre mode on two axes).

## Engine (`packages/client/src/lib/cad/modify.ts`) <!-- req:cad-draft-combine-0008 -->

- `modifyCatalogue()`: pull axes, combine operations, tool shapes, <!-- req:cad-draft-combine-0009 -->
  align faces as data.
- `resolveDraft(feature, bbox?)`: effective pull direction vector, <!-- req:cad-draft-combine-0010 -->
  parting coordinate, side angles, warnings (zero/oversize angle,
  parting outside bbox).
- `resolveMove(feature)`: effective translation (point-to-point <!-- req:cad-draft-combine-0011 -->
  wins), rotation axis/angle/point, copy flag.
- `resolveAlign(feature, bbox)`: translation vector that lands the <!-- req:cad-draft-combine-0012 -->
  chosen face/centre on the target.
- `resolveCombine(feature)`: operation, keep-tool, tool volume <!-- req:cad-draft-combine-0013 -->
  estimate (analytic per primitive shape).
  Junk-tolerant, never throws.

## Kernel <!-- req:cad-draft-combine-0014 -->

- Draft: pull axis/flip, neutral plane at parting offset, side <!-- req:cad-draft-combine-0015 -->
  faces = planar faces perpendicular-ish to pull (normal ⊥ pull);
  split mode halves the body at the parting plane (half-space
  common/cut), drafts each half with opposite sign about the
  parting plane, fuses.
- Move: point-to-point translation, rotation about a point. <!-- req:cad-draft-combine-0016 -->
- Combine: boolean vs primitive tool; keepTool returns a compound <!-- req:cad-draft-combine-0017 -->
  of result + tool.
- Align: bbox-driven translation. <!-- req:cad-draft-combine-0018 -->

## Server (auto-MCP, `cad.modify.*`) <!-- req:cad-draft-combine-0019 -->

`catalogue`, `resolveDraft`, `resolveMove`, `resolveAlign`, <!-- req:cad-draft-combine-0020 -->
`resolveCombine`. Feature zod schemas accept the new fields/kinds.

## Panel <!-- req:cad-draft-combine-0021 -->

Draft & modify section: draft angle/pull axis/parting/split, <!-- req:cad-draft-combine-0022 -->
combine operation/tool/keep-tool, move point-to-point, align
axis/face/target; readouts from the shared engine. EN/CS/SK.
