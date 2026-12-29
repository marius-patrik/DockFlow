# PCB (KiCad) — panel contract

Status: partial (PRD §5.16). Panel id `kicad`, component
`src/panels/KicadPanel.tsx`. KiCad parity 456/531 in
[`../requirements/kicad.md`](../requirements/kicad.md); parity work is
deferred behind the client-working freeze.

## Purpose

A KiCad-parity electronics editor in the Dockflow shell: schematic
capture through PCB layout to manufacturing outputs, for anyone,
with simulation and output generation on the server.

## Behaviour

- Schematic editing: symbols, wires, buses, labels, hierarchy,
  annotation, ERC with an editable pin-conflict matrix.
- PCB layout: placement, routing with differential pairs and length
  tuning, zones and keepouts, design rules including custom
  `.kicad_dru` rules, DRC.
- Symbol and footprint editors, libraries and a content manager.
- SPICE simulation through server-side ngspice.
- Manufacturing outputs: Gerber, drill, BOM, IPC-2581, ODB++,
  assembly and fabrication drawings, job sets; import/export for
  other EDA formats.
- Python scripting and a headless CLI; project lifecycle with
  autosave, backups and recovery.
- Tools live in the global toolbar, menus, keybindings and omnibar
  contributions; the panel body stays content-focused. The panel
  renders its own toolbar only when the global toolbar is unplaced.

## API / data

- tRPC router `kicad` (`src/server/kicad.ts` plus the
  `src/server/kicad-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.
- Project data round-trips through KiCad file formats
  (`.kicad_sch`, `.kicad_pcb`, `.kicad_pro`, `.kicad_sym`,
  `.kicad_mod`) with format fidelity as the contract; panel
  preferences persist per account
  (`dockflow-kicad-prefs-<account>` localStorage mirror).
- Simulation, DRC/ERC checks and manufacturing generation run
  server-side; the client edits and displays.

## Configuration

- No dedicated `settings.yaml` section today; board setup, design
  rules and editor preferences live in the project and the
  per-account panel preferences.
- Shell-wide keys (density, motion, icon sizes, toolbar placement)
  apply like every other panel. A new key lands only with a live
  consumer — a setting that changes nothing is a bug.

## Invariants

- File-format round-trip fidelity: opening and saving a KiCad
  project preserves its content semantically.
- ERC/DRC results come from the server checks, and manufacturing
  outputs generate from the same board model the editor shows.
- A parity box flips only on end-to-end verification.
- Panel failure stays inside its error boundary; human and agent
  paths share procedures and gates.

## Verification

- `.dev/scripts/kicad-smoke.ts` exercises procedures and outputs; unit
  tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console.
- UI changes carry screenshots; behaviour changes flip the matching
  requirements box in the same change.

## Links

- PRD §5.16: [`../PRD.md`](../PRD.md)
- Requirements: [`../requirements/kicad.md`](../requirements/kicad.md)
- Plan: [`../notes/plans/kicad-editor.md`](../notes/plans/kicad-editor.md)
  (slice plans alongside it: `kicad-board-canvas.md`,
  `kicad-board-graphics.md`, `kicad-board-navigation.md`,
  `kicad-board-setup.md`, `kicad-board-sync.md`,
  `kicad-custom-rules.md`, `kicad-design-rule-settings.md`,
  `kicad-placement-depth.md`, `kicad-schematic-clipboard.md`,
  `kicad-schematic-editor.md`, `kicad-view3d-models.md`)
- Decisions: [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md),
  [`../decisions/0017-server-processing-client-frontend.md`](../decisions/0017-server-processing-client-frontend.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)
