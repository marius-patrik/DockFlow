# CAD — panel requirements <!-- req:cad-0001 -->

Status: partial (PRD §5.17). Panel id `cad`, component <!-- req:cad-0002 -->
`plugins/cad/components/CadPanel.tsx`. The Fusion 360 parity
checklist is [`fusion360.md`](fusion360.md); counts derive from
`bun .dev/scripts/parity-count.ts`. Parity work is deferred behind
the client-working freeze.

## Purpose <!-- req:cad-0003 -->

A Fusion 360-parity CAD editor in the Dockflow shell: parametric <!-- req:cad-0004 -->
sketching through solid modelling, assemblies, CAM and drawings,
for anyone, with the geometry kernel on the server.

## Behaviour <!-- req:cad-0005 -->

- Sketching with a constraint solver: driving/driven dimensions, <!-- req:cad-0006 -->
  degrees-of-freedom and conflict diagnostics, solve before
  recompute.
- Solid modelling: extrude, sweep, loft, coil, pipe, split, holes, <!-- req:cad-0007 -->
  threads, fillets, patterns; construction geometry and surfaces;
  sheet metal with flat patterns.
- Assemblies with joints and interference checks; parametric history <!-- req:cad-0008 -->
  with configurations; materials and appearance.
- Simulation, generative design, CAM (2D/3D milling, turning, <!-- req:cad-0009 -->
  probing, additive, laser/plasma/waterjet, nesting, inspection),
  drawings with GD&T annotations, render and animation, electronics
  enclosure fit.
- Documents and projects with versioning and branching; <!-- req:cad-0010 -->
  collaboration with share links and presence.
- Broad import/export (STEP, IGES, STL, 3MF, OBJ, glTF, DXF and <!-- req:cad-0011 -->
  more); open formats use real decoders, and proprietary-format
  status is stated honestly in the plan.
- Tools live in the global toolbar, menus, keybindings and omnibar <!-- req:cad-0012 -->
  contributions; the panel body stays content-focused. The panel
  renders its own toolbar only when the global toolbar is unplaced.

## API / data <!-- req:cad-0013 -->

- tRPC router `cad` (`packages/server/src/cad.ts` plus the <!-- req:cad-0014 -->
  `packages/server/src/cad-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.
- Geometry runs in a server-side OpenCascade kernel worker <!-- req:cad-0015 -->
  ([`../decisions/0029-cad-occt-kernel-worker.md`](../decisions/0029-cad-occt-kernel-worker.md));
  the client sends feature edits and renders tessellated results.
- Designs persist per account in Postgres (`cad_designs`, <!-- req:cad-0016 -->
  `packages/server/src/db/tables/cad-designs.ts`) with a localStorage mirror; the
  newer copy wins on sign-in.

## Configuration <!-- req:cad-0017 -->

- No dedicated `settings.yaml` section today; document, unit and <!-- req:cad-0018 -->
  tool state persist with the design and per account.
- Shell-wide keys (density, motion, icon sizes, toolbar placement) <!-- req:cad-0019 -->
  apply like every other panel. A new key lands only with a live
  consumer — a setting that changes nothing is a bug.

## Invariants <!-- req:cad-0020 -->

- The kernel result is authoritative: the viewport shows the <!-- req:cad-0021 -->
  recomputed body, and a failed feature reports its diagnostic
  instead of silently keeping stale geometry.
- Sketch solving precedes solid recompute; conflicts surface as <!-- req:cad-0022 -->
  diagnostics, never as silent constraint drops.
- A parity box flips only on end-to-end verification. <!-- req:cad-0023 -->
- Panel failure stays inside its error boundary; human and agent <!-- req:cad-0024 -->
  paths share procedures and gates.

## Verification <!-- req:cad-0025 -->

- `.dev/scripts/cad-smoke.ts` and `.dev/scripts/cad-solver-smoke.ts` exercise <!-- req:cad-0026 -->
  the kernel, solver and MCP projection; unit tests run under
  `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console. <!-- req:cad-0027 -->
- UI changes carry screenshots; behaviour changes flip the matching <!-- req:cad-0028 -->
  requirements box in the same change.

## Links <!-- req:cad-0029 -->

- PRD §5.17: [`../../PRD.md`](../PRD.md) <!-- req:cad-0030 -->
- Requirements: [`fusion360.md`](fusion360.md) <!-- req:cad-0031 -->
- Contract: [`fusion360-editor.md`](fusion360-editor.md) <!-- req:cad-0032 -->
  (slice plans alongside it: `cad-bodies.md`, `cad-export.md`,
  `cad-history-depth.md`, `cad-import.md`,
  `cad-sketch-dimensions.md`, `cad-sketch-geometry.md`,
  `cad-viewport.md` and the other `cad-*.md`
  plans)
- Contracts: [`fusion360-editor.md`](fusion360-editor.md) (umbrella), <!-- req:cad-0034 -->
  [`cad-accessibility-i18n.md`](cad-accessibility-i18n.md),
  [`cad-bodies.md`](cad-bodies.md),
  [`cad-draft-combine.md`](cad-draft-combine.md),
  [`cad-dress-up.md`](cad-dress-up.md), [`cad-export.md`](cad-export.md),
  [`cad-form.md`](cad-form.md),
  [`cad-history-depth.md`](cad-history-depth.md),
  [`cad-hole-thread.md`](cad-hole-thread.md),
  [`cad-import.md`](cad-import.md), [`cad-patterns.md`](cad-patterns.md),
  [`cad-sketch-dimensions.md`](cad-sketch-dimensions.md),
  [`cad-sketch-geometry.md`](cad-sketch-geometry.md),
  [`cad-sketch-planes.md`](cad-sketch-planes.md),
  [`cad-surfaces.md`](cad-surfaces.md),
  [`cad-viewport.md`](cad-viewport.md),
  [`cad-viewport-interaction.md`](cad-viewport-interaction.md)
- Decisions: [`../decisions/0029-cad-occt-kernel-worker.md`](../decisions/0029-cad-occt-kernel-worker.md), <!-- req:cad-0033 -->
  [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md),
  [`../decisions/0017-server-processing-client-frontend.md`](../decisions/0017-server-processing-client-frontend.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)
