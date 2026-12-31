# CAD — panel requirements

Status: partial (PRD §5.17). Panel id `cad`, component
`packages/client/src/panels/CadPanel.tsx`. Fusion 360 parity 627/749 in
[`fusion360.md`](fusion360.md);
parity work is deferred behind the client-working freeze.

## Purpose

A Fusion 360-parity CAD editor in the Dockflow shell: parametric
sketching through solid modelling, assemblies, CAM and drawings,
for anyone, with the geometry kernel on the server.

## Behaviour

- Sketching with a constraint solver: driving/driven dimensions,
  degrees-of-freedom and conflict diagnostics, solve before
  recompute.
- Solid modelling: extrude, sweep, loft, coil, pipe, split, holes,
  threads, fillets, patterns; construction geometry and surfaces;
  sheet metal with flat patterns.
- Assemblies with joints and interference checks; parametric history
  with configurations; materials and appearance.
- Simulation, generative design, CAM (2D/3D milling, turning,
  probing, additive, laser/plasma/waterjet, nesting, inspection),
  drawings with GD&T annotations, render and animation, electronics
  enclosure fit.
- Documents and projects with versioning and branching;
  collaboration with share links and presence.
- Broad import/export (STEP, IGES, STL, 3MF, OBJ, glTF, DXF and
  more); open formats use real decoders, and proprietary-format
  status is stated honestly in the plan.
- Tools live in the global toolbar, menus, keybindings and omnibar
  contributions; the panel body stays content-focused. The panel
  renders its own toolbar only when the global toolbar is unplaced.

## API / data

- tRPC router `cad` (`packages/server/src/cad.ts` plus the
  `packages/server/src/cad-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.
- Geometry runs in a server-side OpenCascade kernel worker
  ([`../decisions/0029-cad-occt-kernel-worker.md`](../decisions/0029-cad-occt-kernel-worker.md));
  the client sends feature edits and renders tessellated results.
- Designs persist per account in Postgres (`cad_designs`,
  `packages/client/src/db/tables/cad-designs.ts`) with a localStorage mirror; the
  newer copy wins on sign-in.

## Configuration

- No dedicated `settings.yaml` section today; document, unit and
  tool state persist with the design and per account.
- Shell-wide keys (density, motion, icon sizes, toolbar placement)
  apply like every other panel. A new key lands only with a live
  consumer — a setting that changes nothing is a bug.

## Invariants

- The kernel result is authoritative: the viewport shows the
  recomputed body, and a failed feature reports its diagnostic
  instead of silently keeping stale geometry.
- Sketch solving precedes solid recompute; conflicts surface as
  diagnostics, never as silent constraint drops.
- A parity box flips only on end-to-end verification.
- Panel failure stays inside its error boundary; human and agent
  paths share procedures and gates.

## Verification

- `.dev/scripts/cad-smoke.ts` and `.dev/scripts/cad-solver-smoke.ts` exercise
  the kernel, solver and MCP projection; unit tests run under
  `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console.
- UI changes carry screenshots; behaviour changes flip the matching
  requirements box in the same change.

## Links

- PRD §5.17: [`../../PRD.md`](../PRD.md)
- Requirements: [`fusion360.md`](fusion360.md)
- Plan: [`../plans/fusion360-editor.md`](../plans/fusion360-editor.md)
  (slice plans alongside it: `cad-bodies.md`, `cad-export.md`,
  `cad-history-depth.md`, `cad-import.md`,
  `cad-sketch-dimensions.md`, `cad-sketch-geometry.md`,
  `cad-viewport.md` and the other `cad-*.md`
  plans)
- Contracts: [`fusion360-editor.md`](fusion360-editor.md) (umbrella),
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
- Decisions: [`../decisions/0029-cad-occt-kernel-worker.md`](../decisions/0029-cad-occt-kernel-worker.md),
  [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md),
  [`../decisions/0017-server-processing-client-frontend.md`](../decisions/0017-server-processing-client-frontend.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)
