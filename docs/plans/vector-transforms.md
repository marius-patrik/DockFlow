# Vector Transforms — plan + contract (slice 26, parity §14)

## Scope
Close §14 partials that are document/geometry logic: Rotate/Reflect/Scale/
Shear dialog maths about an arbitrary pivot (Alt-click semantics), Free
Transform perspective/free-distort corner mapping, Transform Each with
preview + copy, Transform panel flip/shear/reference point, Transform Again
copy semantics, puppet pin depth order + expansion applied, envelope
options (preserve shape, distort appearance/pattern/gradient flags honoured
in evaluation), blend spine point editing, repeat on-canvas control geometry
(radial/grid/mirror handles), Transform live-effect reference point,
pattern/gradient-only transforms (objects/fills toggles), Smart Guide
transform hints (centre/edge/intersection), numeric unit expressions
(`10mm+5pt`) for transform entry. On-canvas drag handles for
envelope/repeat/blend-spine stay panel+engine driven (noted in parity).

## Contract
- Engine: `src/lib/illustrator/transform-system.ts`, pure, shared
  client/server. Builds on `path-ops` matrices/`transformNode` and
  `selection-transform` specs; no new dependencies, no profile special cases.
- Model additions are optional: puppet pin `depth`, transform effect
  `referencePoint`. Old documents load unchanged; `normalizeDocument`
  passes them through.
- Server: `src/server/illustrator-transforms.ts` procedures
  `transformOp` (dialog transforms, transform-each, free-distort,
  pattern/gradient-only, spine edit, repeat handles), `transformHints`
  (smart-guide snap candidates), `unitExpression` (parse/evaluate).
  Auto-MCP via registry introspection.
- Panel: new `TransformPanel` section (dialog fields with unit expressions,
  reference-point picker, flip/shear, Transform Each, pattern/gradient
  toggles, repeat/blend-spine/puppet-depth controls where applicable).
- Verification: `tests/unit/illustrator-transform-system.test.ts`, smoke
  checks in `scripts/illustrator-smoke.ts`, Biome + bun build touched files.
