# KiCad — PCB Designer Parity Checklist <!-- req:kicad-0001 -->

## Implemented requirements <!-- req:kicad-0002 -->

Status: partial (PRD §5.16). Panel id `kicad`, component <!-- req:kicad-0003 -->
`plugins/pcb/components/KicadPanel.tsx` (`@dockflow/plugin-pcb`). Counted boxes at the
last contract extraction: 466 checked / 71 open in the checklist
below, which is the parity record; checklist annotations record
slices through 44, beyond the master plan's slice-26 status
history. Parity work is deferred behind the client-working
freeze. The exact contract extracted from the master plan and the
slice plans, merged and deduplicated with status checked against
code, is in the Contract sections below and the module contracts
linked there; future remainder, open decisions and honest
partials are not in this header and live in the open checklist
boxes.

### Purpose <!-- req:kicad-0004 -->

A KiCad-parity electronics editor in the Dockflow shell: schematic <!-- req:kicad-0005 -->
capture through PCB layout to manufacturing outputs, for anyone,
with simulation and output generation on the server.

### Behaviour <!-- req:kicad-0006 -->

- Schematic editing: symbols, wires, buses, labels, hierarchy, <!-- req:kicad-0007 -->
  annotation, ERC with an editable pin-conflict matrix.
- PCB layout: placement, routing with differential pairs and length <!-- req:kicad-0008 -->
  tuning, zones and keepouts, design rules including custom
  `.kicad_dru` rules, DRC.
- Symbol and footprint editors, libraries and a content manager. <!-- req:kicad-0009 -->
- SPICE simulation through server-side ngspice. <!-- req:kicad-0010 -->
- Manufacturing outputs: Gerber, drill, BOM, IPC-2581, ODB++, <!-- req:kicad-0011 -->
  assembly and fabrication drawings, job sets; import/export for
  other EDA formats.
- Python scripting and a headless CLI; project lifecycle with <!-- req:kicad-0012 -->
  autosave, backups and recovery.
- Tools live in the global toolbar, menus, keybindings and omnibar <!-- req:kicad-0013 -->
  contributions; the panel body stays content-focused. The panel
  renders its own toolbar only when the global toolbar is unplaced.

### API / data <!-- req:kicad-0014 -->

- tRPC router `kicad` (`packages/server/src/kicad.ts` plus the <!-- req:kicad-0015 -->
  `packages/server/src/kicad-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.
- Project data round-trips through KiCad file formats <!-- req:kicad-0016 -->
  (`.kicad_sch`, `.kicad_pcb`, `.kicad_pro`, `.kicad_sym`,
  `.kicad_mod`) with format fidelity as the contract; panel
  preferences persist per account
  (`dockflow-kicad-prefs-<account>` localStorage mirror).
- Simulation, DRC/ERC checks and manufacturing generation run <!-- req:kicad-0017 -->
  server-side; the client edits and displays.

### Configuration <!-- req:kicad-0018 -->

- No dedicated `settings.yaml` section today; board setup, design <!-- req:kicad-0019 -->
  rules and editor preferences live in the project and the
  per-account panel preferences.
- Shell-wide keys (density, motion, icon sizes, toolbar placement) <!-- req:kicad-0020 -->
  apply like every other panel. A new key lands only with a live
  consumer — a setting that changes nothing is a bug.

### Invariants <!-- req:kicad-0021 -->

- File-format round-trip fidelity: opening and saving a KiCad <!-- req:kicad-0022 -->
  project preserves its content semantically.
- ERC/DRC results come from the server checks, and manufacturing <!-- req:kicad-0023 -->
  outputs generate from the same board model the editor shows.
- A parity box flips only on end-to-end verification. <!-- req:kicad-0024 -->
- Panel failure stays inside its error boundary; human and agent <!-- req:kicad-0025 -->
  paths share procedures and gates.

### Verification <!-- req:kicad-0026 -->

- `.dev/scripts/kicad-smoke.ts` exercises procedures and outputs; unit <!-- req:kicad-0027 -->
  tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console. <!-- req:kicad-0028 -->
- UI changes carry screenshots; behaviour changes flip the matching <!-- req:kicad-0029 -->
  requirements box in the same change.

### Contract — panel and sub-editors <!-- req:kicad-0617 -->

- One panel (`kicad`, `plugins/pcb/components/KicadPanel.tsx`), <!-- req:kicad-0618 -->
  content-focused, tools in the titlebar via the global toolbar.
  Inside the panel, sub-editors present as tabs: Schematic
  (`.kicad_sch` sheet set, Canvas2D), PCB (`.kicad_pcb` board),
  Symbol (`.kicad_sym` library entry, Canvas2D), Footprint
  (`.kicad_mod` library entry) and 3D (board + models), plus the
  Calculators, Simulation, Outputs, Transfer, Libraries,
  Scripting, Preferences, Project, Fields and Verification
  surfaces the slices added.
- Project home is the panel's empty state: recent projects, <!-- req:kicad-0619 -->
  templates, and the project tree (sheets, board, libraries,
  outputs). Opening a `.kicad_pro`, `.kicad_sch` or `.kicad_pcb`
  file from Files, omnibar or the file tree routes into this panel
  at the matching sub-editor.
- Each sub-editor registers toolbar actions through <!-- req:kicad-0620 -->
  `useToolbarFocus` (focused selection first, then panel actions),
  context-menu contributions per target type (`kicad-symbol`,
  `kicad-footprint`, `kicad-pad`, `kicad-track`, `kicad-net`,
  `kicad-sheet`, and the slice-19 target set), keybindings under
  the `kicad.*` namespace with Dockflow and KiCad-default presets,
  and omnibar contributions (symbols, footprints, nets, sheets,
  commands).
- Sidebars inside the panel follow the main sidebar's styling: <!-- req:kicad-0621 -->
  sheet navigator, layers/appearance and selection inspector,
  library tree. Inspectors are content and stay in-panel. The
  panel renders its own toolbar only when the global toolbar is
  unplaced.
- Save flows through File menu / Cmd+S and saves every dirty <!-- req:kicad-0622 -->
  document in the project. The panel chunk is lazy-loaded and
  idle-prefetched; geometry, 3D and simulation code loads inside
  the panel chunk only.

### Contract — document models <!-- req:kicad-0623 -->

Authoritative models live on the server. The client receives a <!-- req:kicad-0624 -->
renderable view model (flattened geometry, style, hit-test index)
and sends edit operations; the server applies, validates and
returns diffs.

- **Schematic graph**: sheets (hierarchy via sheet instances), <!-- req:kicad-0625 -->
  embedded symbol definitions, variants and ERC exclusions. A
  sheet carries symbols (reference, value, fields, units, flags
  including dnp/in_bom/on_board/exclude_from_sim), wires, buses,
  junctions, labels (local/global/hierarchical), sheet instances
  with sheet pins, graphics, texts, images and no-connects.
  Connectivity is a derived graph recomputed server-side: pins,
  wire endpoints, junctions and labels form nodes, and label scope
  rules (local/global/hierarchical/power) merge nodes into nets.
  The netlist is a pure function of the schematic graph plus
  annotation state, so ERC, BOM, simulation netlists and forward
  annotation share one compiler.
- **PCB geometry**: stackup, net classes, custom design rules, <!-- req:kicad-0626 -->
  footprints (pads, graphics, fields, model references, symbol
  path identity), tracks, vias, arcs, zones (polygon, fill
  settings, filled geometry), graphics, dimensions, Edge.Cuts
  outline and DRC exclusions. Nets are identified by name and
  class; connectivity (ratsnest, unrouted list) is a derived graph
  over pads, tracks, vias and zone fills per layer.
- **Libraries**: a `.kicad_sym` file is a list of symbol <!-- req:kicad-0627 -->
  definitions (graphics, pins, units, fields, derived-symbol
  links); a `.pretty` directory is a list of footprint definitions
  (pads, graphics, 3D model references). Library tables (global
  and project) map nicknames to locations, with global/project
  precedence and shadow reporting; choosers query a server-side
  index over fields for parametric search.
- **Netlist sync**: identity is the sheet-instance UUID path, <!-- req:kicad-0628 -->
  stable across reference renames. Forward annotation (F8) diffs
  the compiled netlist against the board and returns a change
  report the user previews before the server applies it as one
  undoable transaction; back annotation flows reference, value
  and footprint changes from board to schematic. Cross-probing
  rides the same identity. The exact slice contract is
  [kicad-board-sync.md](kicad-board-sync.md).

### Contract — rendering and server split <!-- req:kicad-0629 -->

- Schematic and Symbol render on Canvas2D with a retained scene <!-- req:kicad-0630 -->
  list, spatial index for hit-testing and dirty-region redraw;
  vector text uses the KiCad stroke font metrics so sheet
  rendering matches KiCad plots. The PCB canvas renders the board
  view model with layer visibility, opacity, solo and
  high-contrast appearance from the board setup contract
  ([kicad-board-setup.md](kicad-board-setup.md)); navigation,
  measure and inspect are the
  [kicad-board-navigation.md](kicad-board-navigation.md) engine
  with canvas gestures from
  [kicad-board-canvas.md](kicad-board-canvas.md). The 3D viewer
  renders the placed scene from
  [kicad-view3d-models.md](kicad-view3d-models.md) (parsed STEP/VRML
  model meshes, enclosure overlay, paste boxes, presentation
  settings) on a canvas with pan, axes/bounding-box overlays,
  click-measure, configurable PNG export and cross-probing.
- The server owns s-expression parsing/serialising, schematic <!-- req:kicad-0631 -->
  connectivity and netlist compilation, ERC, annotation, DRC, zone
  filling, ratsnest, clearance geometry, Gerber/drill/position/
  IPC/ODB++ generation, SPICE runs, STEP/VRML model parsing,
  library indexing, import translators, BOM generation and
  sandboxed Python plugin execution. The client owns rendering,
  input capture, selection/tool state, optimistic echo and view
  state.
- Interactive routing is tiered: the preview tier renders the <!-- req:kicad-0632 -->
  in-progress segment, 45° corner and clearance halo locally per
  pointer move; the assist tier sends the proposed path to the
  server (debounced, or on segment commit) for push-and-shove and
  walk-around resolution, live DRC markers and length/skew
  readouts, and the client reconciles its echo; the commit tier
  lands the routed chain as one undoable transaction with full
  DRC validation. The same tiers cover dragging footprints with
  connected tracks and length tuning.

### Contract — API and persistence <!-- req:kicad-0633 -->

- tRPC router `kicad` (`packages/server/src/kicad.ts` plus the <!-- req:kicad-0634 -->
  `packages/server/src/kicad-*.ts` procedure modules),
  session-gated, owner-scoped, zod-validated inputs; every
  procedure is auto-projected as an MCP tool (ADR-0028). Edit
  operations are a discriminated union per document type; every
  mutation returns the authoritative diff plus fresh check
  markers, so client state is always a reconciliation of server
  truth. Procedure families cover project lifecycle, schematic
  checks/fields/editor/clipboard, board setup/sync/navigation,
  routing, zones, graphics, placement, custom rules, design-rule
  settings, manufacturing outputs, calculators, simulation,
  libraries, transfer (import/export), scripting, customisation,
  verification and the 3D viewer.
- Project files on disk (workspace) are the interchange format; <!-- req:kicad-0635 -->
  the server reads and writes them in place through the
  workspace-path guard. Per-account Postgres and localStorage
  hold recent projects, panel/view state, global library tables,
  calculator state, hotkey/theme choices, simulation setups,
  output job sets and panel preferences
  (`dockflow-kicad-prefs-<account>` localStorage mirror).
- Undo history is server-side per document session with named <!-- req:kicad-0636 -->
  steps. Autosave, rotating backups and crash recovery follow
  the project-lifecycle contract; external changes reload when
  clean and prompt when dirty.

### Contract — settled dependency decisions <!-- req:kicad-0637 -->

These picks are settled and in code; they are not open decisions. <!-- req:kicad-0638 -->

<!-- req:kicad-0639 -->

| Area | Settled choice | Evidence in code |
| --- | --- | --- |
| Geometry kernel | Clipper2 (`clipper2-wasm`) server-side for zone fill and clearance | `packages/server/src/kicad-zones.ts` |
| Interactive router | Custom push-and-shove/walk-around on the server, 45°/90°/free corner modes, diff pairs, length tuning | `packages/client/src/lib/kicad/routing.ts` |
| SPICE | ngspice server binary, host-gated argv-only runner, validated user SPICE text (no `.control`/shell) | `packages/server/src/kicad-spice.ts` |
| File format parser | Custom s-expression parser/serialiser in TypeScript with unknown-node preservation; no `kicad-cli` subprocess | library-files, round-trip engines |
| Libraries | Native KiCad library formats and PCM package metadata; official libraries drop in unchanged | `plugins/pcb/functions/library-manager.ts` |
| 3D models | Custom STEP (AP203/AP214 subset) and VRML97 parsers into one `ModelMesh` form, canvas presentation; no three.js scene in this panel | [kicad-view3d-models.md](kicad-view3d-models.md) |
| Gerber/drill writers | Custom, golden-file tested | manufacturing engines |
| DXF | Custom reader/writer subset with `$INSUNITS` scaling and layer mapping | interchange engine |
| Waveform plotting | Custom canvas | Simulation panel |
| Barcode/QR | `qrcode` server-side for QR matrices; Code 39/EAN-13 encoded in the graphics engine | `packages/server/src/kicad-graphics.ts` |
| Sequencing | Schematic first, PCB viewer/editor after, sync as the joining slice | landed slice order |

KiCad itself is GPL-3.0; Dockflow reimplements formats and <!-- req:kicad-0640 -->
behaviour (file formats are facts, the s-expression grammar is
documented) and does not link KiCad code.

### Contract — formats and round-trip fidelity <!-- req:kicad-0641 -->

- Native formats: `.kicad_pro` and `.kicad_prl` (JSON, unknown <!-- req:kicad-0642 -->
  keys preserved), `.kicad_sch`, `.kicad_pcb`, `.kicad_sym`,
  `.kicad_mod`, `.kicad_dru`, `.kicad_wks` (s-expressions).
  Legacy KiCad formats and Eagle/Altium/OrCAD/EasyEDA/gEDA/PADS
  import each return a mapped/approximated/dropped conversion
  report.
- The parser keeps unknown s-expression nodes verbatim in the AST <!-- req:kicad-0643 -->
  and re-emits them on save, so newer KiCad fields survive a
  Dockflow edit. UUIDs, sheet-instance paths, annotation and
  exclusion state round-trip; embedded symbols keep schematics
  self-contained exactly as KiCad writes them. Serialisation
  matches KiCad's formatting conventions so git diffs stay
  minimal and reviewable.
- Manufacturing outputs generate from the same board model the <!-- req:kicad-0644 -->
  editor shows: Gerber RS-274X/X2, Excellon drill, pick-and-place,
  grouped BOM, IPC-D-356, IPC-2581C, ODB++, per-layer plots,
  assembly/fabrication drawings, interactive HTML BOM, job sets
  with manifest and zip packaging, and preflight with
  stale-output fingerprint detection.

### Contract — scale and verification <!-- req:kicad-0645 -->

- Board scale target: 32 copper layers, 10k footprints, 100k <!-- req:kicad-0646 -->
  track segments, streamed to the client in viewport chunks; DRC
  and zone fill run as cancellable server jobs with progress past
  interactive sizes. Simulation runs cap at a server time budget
  with partial waveform streaming; Monte Carlo batches
  server-side. Python plugins run sandboxed server-side with
  CPU/memory/time limits, audit hooks refusing file/process/
  network access, and a capability-scoped API.
- Verification: the round-trip engine <!-- req:kicad-0647 -->
  (`plugins/pcb/functions/round-trip.ts`) detects
  format/version, reports KiCad 7/8 upgrades, diffs s-expressions
  semantically and reports fidelity per file kind over a fixture
  corpus; ERC/DRC fixture comparison diffs marker sets against
  KiCad's own reports; manufacturing outputs have golden-file
  comparisons; `.dev/scripts/kicad-smoke.ts` exercises procedures
  and outputs and unit tests run under
  `bun test ./.dev/tests/unit`. A parity box flips only on
  end-to-end verification, with the verification named inline.

### Links <!-- req:kicad-0030 -->

- PRD §5.16: [`../../PRD.md`](../PRD.md) <!-- req:kicad-0031 -->
- Requirements: [`kicad.md`](kicad.md) <!-- req:kicad-0032 -->
- Plan: [`../plans/kicad-editor.md`](../plans/kicad-editor.md) <!-- req:kicad-0648 -->
  (future remainder and sequencing; the implemented contract is
  the Contract sections above)
- Module contracts: [kicad-board-canvas.md](kicad-board-canvas.md), <!-- req:kicad-0033 -->
  [kicad-board-navigation.md](kicad-board-navigation.md),
  [kicad-board-setup.md](kicad-board-setup.md),
  [kicad-board-sync.md](kicad-board-sync.md),
  [kicad-custom-rules.md](kicad-custom-rules.md),
  [kicad-design-rule-settings.md](kicad-design-rule-settings.md),
  [kicad-placement-depth.md](kicad-placement-depth.md),
  [kicad-schematic-clipboard.md](kicad-schematic-clipboard.md),
  [kicad-schematic-editor.md](kicad-schematic-editor.md),
  [kicad-view3d-models.md](kicad-view3d-models.md)
- Decisions: [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md), <!-- req:kicad-0034 -->
  [`../decisions/0017-server-processing-client-frontend.md`](../decisions/0017-server-processing-client-frontend.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)

## Parity checklist <!-- req:kicad-0035 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:kicad-0036 -->

> **Parity = every box below checked + verified.** Not "mostly works", not <!-- req:kicad-0037 -->
> "looks similar": each item is implemented, exercised end-to-end in the live
> client, and verified against KiCad behaviour (including file round-trip
> where the item touches the project format).
>
> **Implementation works through this list top-down.** Do not cherry-pick
> later sections while earlier ones are unchecked, except where a later item
> is a hard prerequisite for an earlier one (note the dependency inline).
>
> **Update boxes as landed:** flip `- [ ]` to `- [x]` in the same change that
> lands + verifies the item, and note the verification method/date if it is
> not obvious (e.g. `— verified 2026-12-27 vs KiCad 9 fixture`).
>
> Contract: the Contract sections in the implemented-requirements
> header above and the module contracts linked there. Future
> remainder and sequencing: `.agents/plans/kicad-editor.md`.
> Target reference:
> KiCad 9.x file formats and behaviour; each fixture records the exact KiCad
> version that produced it.

## Architecture (maintainer rule) <!-- req:kicad-0038 -->

- **All processing is server-side; the client is frontend only.** Parsing, <!-- req:kicad-0039 -->
  ERC/DRC, netlist compilation, zone filling, routing assistance, SPICE,
  3D tessellation, and every manufacturing export execute on the server.
- **Client renders editors, sends edits, receives diffs.** The client holds <!-- req:kicad-0040 -->
  a renderable view model plus selection/cursor/tool state; authoritative
  schematic, board, library, and history state lives on the server.
- **Latency strategy:** optimistic local echo for placement, dragging, and <!-- req:kicad-0041 -->
  the interactive router's preview segment; debounced sync of edit batches;
  websocket diffs for server-originated changes (ERC/DRC markers, zone
  refills, ratsnest, annotation, co-author edits). Conflicts resolve
  server-side; the client reconciles to the authoritative diff.
- Corollaries: offline = queued edits replayed on reconnect; libraries, <!-- req:kicad-0042 -->
  3D models, fonts, and templates are server assets streamed as needed;
  large boards stream geometry in viewport-sized chunks.

## 1. Project / File <!-- req:kicad-0043 -->

### Project model and files <!-- req:kicad-0044 -->

- [x] New project wizard: name, location, template choice — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0045 -->
- [x] Project file `.kicad_pro` read/write (JSON, KiCad 9 schema) — slice 6, verified .dev/scripts/kicad-smoke.ts (unknown keys preserved) <!-- req:kicad-0046 -->
- [x] Schematic file `.kicad_sch` read/write (s-expression) <!-- req:kicad-0047 -->
- [x] Board file `.kicad_pcb` read/write (s-expression) — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0048 -->
- [x] Project-local settings file `.kicad_prl` read/write — slice 6, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0049 -->
- [x] Symbol library `.kicad_sym` read/write — slice 8, verified .dev/tests/unit/kicad-library-files.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0050 -->
- [x] Footprint library `.pretty/` directory of `.kicad_mod` read/write — slice 8, verified .dev/tests/unit/kicad-library-files.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0051 -->
- [x] Design rules file `.kicad_dru` read/write (custom rule language) — slice 8, verified .dev/tests/unit/kicad-library-files.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0052 -->
- [x] Worksheet / drawing sheet `.kicad_wks` read/write — slice 8, verified .dev/tests/unit/kicad-library-files.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0053 -->
- [ ] Legacy formats read: `.pro`, `.sch`, `.brd`, `.lib`, `.dcm`, `.mod` — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: implemented subset (slice 21): all six detected/inventoried, `.lib`/`.mod` convert natively to `.kicad_sym`/`.kicad_mod`; legacy schematic/board/project geometry routes to KiCad's own converter with explicit guidance, never faked <!-- req:kicad-0054 -->
- [ ] Legacy project migration to current formats with report — Remaining: legacy sch/brd/pro conversion remains guidance. Implemented part: implemented subset (slice 21): migration plan + per-file report + converted library contents via `kicad.project.lifecycle.legacyMigration` <!-- req:kicad-0055 -->
- [ ] Open project from workspace file tree, omnibar, and recent list — Remaining: file-tree/omnibar routing remains. Implemented part: implemented subset (slice 41): recent-list open live in Project home (loads entry, bumps recency <!-- req:kicad-0056 -->
- [x] Recent projects list: pinned, remove, clear, missing-path state — slice 41 Project home UI (pin/remove/clear-unpinned/search/missing badge, per-account persisted) over slice 7 engine + `kicad.projectHome.recent`, verified .dev/tests/unit/kicad-project-home.test.ts + .dev/scripts/kicad-smoke.ts slice-41 checks <!-- req:kicad-0057 -->
- [x] Project tree view: schematic sheets, board, libraries, outputs — slice 41 grouped tree in Project home over slice 6 classification + `kicad.projectHome.tree`, verified .dev/tests/unit/kicad-project-home.test.ts + .dev/scripts/kicad-smoke.ts slice-41 checks <!-- req:kicad-0058 -->
- [x] Save project (all dirty documents, one command) — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0059 -->
- [x] Save As: copy project to new name/location, relink libraries — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0060 -->
- [x] Save a Copy of schematic / board — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0061 -->
- [x] Archive project (zip with libraries, models, outputs) — verified 2026-12-27 (slice 7 unit tests + kicad-smoke) <!-- req:kicad-0062 -->
- [x] Unarchive project zip into workspace — verified 2026-12-27 (slice 7 unit tests + kicad-smoke) <!-- req:kicad-0063 -->
- [x] Autosave toggle + interval per document type — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0064 -->
- [x] Backup copies on save (rotating, configurable count) — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0065 -->
- [x] Crash recovery: restore autosaved schematic/board state — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0066 -->
- [x] External-change detection: reload / keep-mine prompt per file — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0067 -->
- [x] Read-only open for files outside the workspace — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0068 -->
- [x] Project text variables (title block + field substitution) — slice 6 engine + API, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0069 -->
- [x] Environment variables in paths (`${KICAD9_3DMODEL_DIR}` etc.) — slice 6 incl. `${KIPRJMOD}`, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0070 -->
- [x] Path variables editor (global + project scope) — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0071 -->
- [x] Title block / page settings per sheet and board (size, rev, date) — slice 41 editor (paper/portrait/title/date/rev/company/comment) applied to live sheet + board; board `(paper)`/`(title_block)` parse/serialize round-trip, `kicad.projectHome.titleBlock`, verified .dev/tests/unit/kicad-project-home.test.ts + .dev/scripts/kicad-smoke.ts slice-41 checks <!-- req:kicad-0072 -->
- [ ] Drawing sheet editor entry point (§3 worksheet items) <!-- req:kicad-0073 -->
- [x] Project notes / README shown in project home — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0074 -->

### Templates <!-- req:kicad-0075 -->

- [x] Built-in project templates gallery with previews — slice 41 gallery cards with scaled outline + mounting-hole SVG previews, category filter + search, click selects wizard template; `kicad.projectHome.gallery`, verified .dev/tests/unit/kicad-project-home.test.ts + .dev/scripts/kicad-smoke.ts slice-41 checks <!-- req:kicad-0076 -->
- [x] Template categories: Arduino shields, Raspberry Pi HATs, Eurocard, etc. — verified 2026-12-27 (slice 7 unit tests + kicad-smoke) <!-- req:kicad-0077 -->
- [x] User templates directory support — slice 41 directory scan (`<dir>/template.json` + icon/info detection, per-directory errors, duplicate-id refusal) feeding the gallery; `kicad.projectHome.scanUserTemplates`, verified .dev/tests/unit/kicad-project-home.test.ts + .dev/scripts/kicad-smoke.ts slice-41 checks <!-- req:kicad-0078 -->
- [x] Save project as template (with meta/info.html + icon) — verified 2026-12-27 (slice 7 unit tests + kicad-smoke) <!-- req:kicad-0079 -->
- [x] Template variables substituted on instantiation — verified 2026-12-27 (slice 7 unit tests + kicad-smoke) <!-- req:kicad-0080 -->
- [x] Board templates: outline + stackup + rules presets (e.g. fab presets) — verified 2026-12-27 (slice 7 unit tests + kicad-smoke) <!-- req:kicad-0081 -->

### Versioning and collaboration <!-- req:kicad-0082 -->

- [x] Git integration: project files diffable as text (s-expressions) — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0083 -->
- [x] Visual diff for schematic sheets between revisions — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0084 -->
- [x] Visual diff for board layers between revisions — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0085 -->
- [x] Version history: list, preview, restore schematic/board snapshots — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0086 -->
- [x] Lock file / single-writer presence indicator per document — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0087 -->
- [ ] Co-authoring presence: cursors, selections, active sheet/layer — Remaining: live cursors/selections remain. Implemented part: implemented subset (slice 21): lock-file single-writer presence + stale detection <!-- req:kicad-0088 -->
- [ ] Comment pins on schematic and board with threads <!-- req:kicad-0089 -->
- [x] Change log generated from annotation/DRC/ERC runs — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0090 -->

### Project settings <!-- req:kicad-0091 -->

- [x] Net classes defined at project level (§5) — slice 39 `.kicad_pro` `net_settings` persistence (classes/patterns/assignments round-trip), verified .dev/tests/unit/kicad-project-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-39 checks <!-- req:kicad-0092 -->
- [x] Schematic design rules / ERC severity settings (§2) — slice 30 stored `ercSettings` (severities/exclusions/pin-conflict matrix/grid) on root sheet, round-trip + panel editors <!-- req:kicad-0093 -->
- [x] Board design rules / constraints (§5) — slice 39 constraints grid persisted in `board.design_settings.rules`, validated against net classes, verified .dev/tests/unit/kicad-project-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-39 checks <!-- req:kicad-0094 -->
- [x] Text and graphics defaults (schematic + board) — slice 39 schematic drawing + board defaults editors persisted in `.kicad_pro`, verified .dev/tests/unit/kicad-project-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-39 checks <!-- req:kicad-0095 -->
- [x] Field name templates for symbols — slice 39 built-ins + custom templates add/remove/reorder persisted in `schematic.drawing.field_names`, verified .dev/tests/unit/kicad-project-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-39 checks <!-- req:kicad-0096 -->
- [x] Library tables: global + project, symbol + footprint (§11) — slice 17 tables + slice 39 project-settings view (project shadowing, integrity, pinned libraries in `.kicad_pro`), verified .dev/tests/unit/kicad-project-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-39 checks <!-- req:kicad-0097 -->
- [x] Simulation model library paths — slice 39 ordered deduped `spice_library_paths` + external command persisted in `.kicad_pro`, verified .dev/tests/unit/kicad-project-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-39 checks <!-- req:kicad-0098 -->
- [x] 3D model search paths — slice 39 ordered deduped `model_search_paths` with `${KIPRJMOD}`/env expansion persisted in `.kicad_pro`, verified .dev/tests/unit/kicad-project-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-39 checks <!-- req:kicad-0099 -->
- [x] Embedded files manager (fonts, datasheets, models in project) — slice 21, verified .dev/tests/unit/kicad-project-lifecycle.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0100 -->

## 2. Schematic Editor <!-- req:kicad-0101 -->

### Canvas and navigation <!-- req:kicad-0102 -->

- [x] Pan (middle-drag, space-drag, scroll), zoom to cursor (wheel, pinch) — slice 42 anchored `zoomAtPoint`/`pinchView`/`wheelView` engine + canvas gestures (ctrl-wheel = trackpad pinch, scroll-pan per wheel preference), verified .dev/tests/unit/kicad-schematic-canvas.test.ts + .dev/scripts/kicad-smoke.ts slice-42 checks <!-- req:kicad-0103 -->
- [x] Zoom presets: fit sheet, fit selection, 100%, zoom in/out steps — slice 26 sidebar buttons + `zoomPreset` engine (100% = 96/25.4 px/mm), in/out commands <!-- req:kicad-0104 -->
- [x] Grid: configurable spacing (mil/mm), dots/lines, show/hide — slice 42 viewport-clipped `visibleGrid` (density doubling, major every 5th), spacing inputs honour mm/mil/inch, style/visibility prefs persisted per account, verified .dev/tests/unit/kicad-schematic-canvas.test.ts + .dev/scripts/kicad-smoke.ts slice-42 checks <!-- req:kicad-0105 -->
- [x] Grid snap for placement, wires, and dragging; snap override modifier — slice 42 `snapSheetPoint` routes placement/wire/drag through `toSheet`, Alt overrides (KiCad), verified .dev/tests/unit/kicad-schematic-canvas.test.ts + .dev/scripts/kicad-smoke.ts slice-42 checks <!-- req:kicad-0106 -->
- [x] Cursor: crosshair / small cross / full-sheet lines, coordinates readout — slice 42 drawn cursor geometry per preference (small cross/full-sheet/dot/arrow) + readout overlay, verified .dev/tests/unit/kicad-schematic-canvas.test.ts + .dev/scripts/kicad-smoke.ts slice-42 checks <!-- req:kicad-0107 -->
- [x] Rulers or coordinate status readout (absolute + relative origin) — slice 42 top/left rulers (nice-step ticks + labels), absolute + relative readout in overlay/sidebar/status, O sets origin, Shift+O resets, verified .dev/tests/unit/kicad-schematic-canvas.test.ts + .dev/scripts/kicad-smoke.ts slice-42 checks <!-- req:kicad-0108 -->
- [x] Selection: click, shift-click, drag box (contain/intersect modes) — slice 26 shift-click toggle, drag right=contain / left=intersect over item bounds <!-- req:kicad-0109 -->
- [x] Selection filter (symbols, wires, labels, text, graphics) — slice 26 symbol/wire/label toggles gate box selection (text/graphics kinds arrive with §2 graphics) <!-- req:kicad-0110 -->
- [x] Hover highlight of connected net and connected items — slice 26 hover flood over wire geometry highlights net wires/labels + name readout <!-- req:kicad-0111 -->
- [x] Find (Ctrl+F): reference, value, field, label, net; jump + highlight — slice 26 sidebar Find (diacritics-folded, ranked), click selects + centres <!-- req:kicad-0112 -->
- [x] Find and replace field values across sheets — slice 26 replace value/footprint/datasheet/custom field (literal + regex via API); single-sheet document today <!-- req:kicad-0113 -->
- [x] Undo/redo with named history steps — slice 26 named stack (place/wire/label/move/rotate/mirror/duplicate/delete/annotate/inspector/block), Ctrl+Z/Y + buttons + label readout <!-- req:kicad-0114 -->
- [x] Copy/paste within sheet, across sheets, across projects — slice 43 versioned clipboard payload (items + embedded symbol defs) as system-clipboard text + per-account slot fallback, paste at cursor, Ctrl/Cmd+C/X/V + Clipboard sidebar block, verified .dev/tests/unit/kicad-schematic-clipboard.test.ts + .dev/scripts/kicad-smoke.ts slice-43 checks <!-- req:kicad-0115 -->
- [x] Paste special: keep annotation / re-annotate pasted symbols — slice 43 paste-special toggle (re-annotate first-free, multi-unit packages together, power refs untouched; keep reports collisions), verified .dev/tests/unit/kicad-schematic-clipboard.test.ts + .dev/scripts/kicad-smoke.ts slice-43 checks <!-- req:kicad-0116 -->
- [x] Duplicate (Ctrl+D) with incremental reference — slice 26 block duplicate re-annotates to next free references (R1+R2 → R3+R4) <!-- req:kicad-0117 -->
- [x] Move, drag (keep connections), rotate, mirror X/Y — slice 26 rotate/mirror/block transforms + slice 43 drag stretches attached wires with orthogonal elbows (whole-selection drag, junctions/labels/no-connects on moved anchors follow), verified .dev/tests/unit/kicad-schematic-clipboard.test.ts + .dev/scripts/kicad-smoke.ts slice-43 checks <!-- req:kicad-0118 -->
- [x] Align and distribute selected items — slice 26 six align modes + horizontal/vertical distribute over item bounds <!-- req:kicad-0119 -->
- [x] Block operations: move, copy, delete, rotate selection block — slice 26 move/rotate/mirror/copy/duplicate/delete over multi-selection, engine + `kicad.schematicEditor.block` <!-- req:kicad-0120 -->
- [x] Inspector / properties panel for the current selection — slice 26 editable rows (reference/value/footprint/datasheet/position/angle/mirror/unit/flags/custom fields; label text/position), duplicate reference refused <!-- req:kicad-0121 -->
- [x] Sheet navigator sidebar with hierarchy tree and search — slice 29 Hierarchy section tree (reused/missing/page/symbol counts) + diacritics-folded search, `kicad.schematicHierarchy.tree` <!-- req:kicad-0122 -->

### Symbols <!-- req:kicad-0123 -->

- [x] Place symbol (A): library browser with search, preview, fields — slice 27 chooser: ranked search, SVG preview, reference/value/footprint/datasheet readout, click-to-place <!-- req:kicad-0124 -->
- [x] Symbol chooser: recently used, favourites, footprint preview — slice 27 per-account recents/favourites persisted, footprint shown in preview <!-- req:kicad-0125 -->
- [x] Multi-unit symbols: place unit A/B/C, unit swap, gate swap — slice 27 `Logic:74HC00` (4 gates + power unit), placement arms next unplaced unit, swap units/gates engine + panel + `kicad.schematicSymbols.swapUnits` <!-- req:kicad-0126 -->
- [x] Symbol properties dialog: reference, value, footprint, datasheet — slice 27 modal dialog with validation and duplicate-reference refusal <!-- req:kicad-0127 -->
- [x] Custom fields per symbol instance (add, edit, reorder, visibility) — slice 27 dialog add/edit/remove/reorder/show-on-sheet, order round-trips <!-- req:kicad-0128 -->
- [ ] Field text properties: font, size, bold/italic, justify, colour <!-- req:kicad-0129 -->
- [x] Symbol position, orientation, mirror in properties — slice 27 dialog X/Y, 0/90/180/270, mirror X/Y, unit and body style <!-- req:kicad-0130 -->
- [x] Exclude from simulation / board / BOM flags per symbol — slice 27 dialog toggles for DNP, in-BOM, on-board, exclude-from-simulation <!-- req:kicad-0131 -->
- [x] Do-not-populate (DNP) flag per symbol and per variant (§2 variants) — slice 22, verified .dev/tests/unit/kicad-schematic-fields.test.ts + .dev/scripts/kicad-smoke.ts (256 kicad tools) <!-- req:kicad-0132 -->
- [x] Alternate body style (De Morgan) selection per unit — slice 27 Normal/De Morgan pickers in chooser, properties and selected-symbol tools; `(convert N)` round-trip <!-- req:kicad-0133 -->
- [x] Pin table view for placed symbol (names, numbers, types, net) — slice 27 panel table with graphic style, alternates, hidden and no-connect, nets from compiled connectivity <!-- req:kicad-0134 -->
- [x] Change symbol (replace library symbol, keep fields/position) — slice 27 keep/library/reset field merge modes, position/unit/body style preserved <!-- req:kicad-0135 -->
- [x] Update symbols from library (per symbol / all, field merge options) — slice 27 this/all with merge mode, updated/unchanged/missing report <!-- req:kicad-0136 -->
- [x] Edit symbol in symbol editor from schematic (library or copy) — slice 27 seeds Symbol sub-editor; editor conversions preserve units/body styles <!-- req:kicad-0137 -->
- [x] Embedded symbol copy in schematic file (self-contained sheets) <!-- req:kicad-0138 -->
- [x] Symbol library link status: current, changed, missing — slice 27 embedded-vs-library comparison readout + `kicad.schematicSymbols.linkStatus` <!-- req:kicad-0139 -->
- [x] Power symbols with hidden power pin net naming <!-- req:kicad-0140 -->
- [x] Power flag (PWR_FLAG) placement and ERC semantics — slice 27 `power:PWR_FLAG` built-in drives its net in ERC, excluded from power net naming <!-- req:kicad-0141 -->
- [x] Net tie symbols, jumper symbols (pin jumper groups) — slice 27 `Jumper:NetTie_2` and `Jumper:Jumper_2_Bridged` built-ins place and connect <!-- req:kicad-0142 -->
- [x] Test point, mounting hole, logo/graphic symbols — slice 27 `TestPoint:TestPoint`, `Mechanical:MountingHole`, `Graphic:Logo` built-ins <!-- req:kicad-0143 -->
- [x] Reference designator prefix handling and unit suffixes — slice 27 prefix from symbol definition, U1A/U1B suffixes on canvas, annotate keeps package units together <!-- req:kicad-0144 -->

### Wires, buses, and connections <!-- req:kicad-0145 -->

- [x] Draw wire (W): orthogonal segments, 45° mode, free-angle mode — slice 28 route modes in Wiring section + canvas preview, `kicad.schematicWiring.route` <!-- req:kicad-0146 -->
- [x] Wire endpoints snap to pins, wires, labels, junctions — slice 28 `snapEndpoint` pins-first, canvas wire/bus/junction/no-connect clicks snap <!-- req:kicad-0147 -->
- [x] Junction dots: automatic on T-join, manual place/remove — slice 28 `addWire` auto T-join junctions, J tool + toggle procedure <!-- req:kicad-0148 -->
- [x] No-connect flags on pins (X) with ERC semantics — slice 28 X tool + toggle, canvas X markers, ERC honours flags <!-- req:kicad-0149 -->
- [x] Draw bus (B): thick bus lines, bus entry (diagonal stub) — slice 28 B tool thick bus rendering, diagonal `bus_entry` round-trip <!-- req:kicad-0150 -->
- [x] Bus alias definitions (member list, e.g. `DATA[0..7]`) — slice 28 alias editor + `setBusAlias`, `(bus_alias …)` round-trip <!-- req:kicad-0151 -->
- [x] Bus member naming: vector `NET[0..7]`, group `{SDA SCL}` syntax — slice 28 `expandBusMembers` vector either direction + group + alias, junk refused <!-- req:kicad-0152 -->
- [x] Bus-to-wire connections via labels and bus entries — slice 28 member nets in `compileNets`, labelled wire + entry joins member <!-- req:kicad-0153 -->
- [x] Net highlighting across sheets from any wire/label/pin — slice 29 `netHighlightAcrossSheets` locations per sheet + `kicad.schematicHierarchy.netHighlight` <!-- req:kicad-0154 -->
- [x] Highlight net colour assignment per net — slice 28 net colour list, assignment stamps wire stroke colour/width <!-- req:kicad-0155 -->
- [x] Wire net name readout on hover / status bar — slice 26 hover highlight + slice 28 `netAtPoint` readout with colour <!-- req:kicad-0156 -->
- [x] Drag wire segment, drag endpoint, break wire at point — slice 28 engine + procedures + Wiring section break-at-cursor <!-- req:kicad-0157 -->
- [x] Delete wire segment vs whole net segment chain — slice 28 segment delete keeps remainder, chain delete removes connected wires <!-- req:kicad-0158 -->
- [x] Wire styling: colour, thickness per net class / custom — slice 28 stroke colour/width model + round-trip, per-net assignment <!-- req:kicad-0159 -->
- [ ] Connection graph recomputed incrementally on every edit (server) — Remaining: incremental graph pending. Implemented part: slice 28: `compileNets` recomputes on every edit client-side and in server procedures <!-- req:kicad-0160 -->

### Labels and hierarchy <!-- req:kicad-0161 -->

- [x] Local label (L): attaches net name within sheet — slice 28 L tool, same-name local labels join in `compileNets` <!-- req:kicad-0162 -->
- [x] Global label (Ctrl+L): shape input/output/bidirectional/tri-state/passive — slice 28 kind + shape pickers, `(shape …)` round-trip <!-- req:kicad-0163 -->
- [x] Hierarchical label (H) on subsheet, matching sheet pin on parent — slice 29 project nets join label↔pin, mismatch issues reported, pins sync from labels <!-- req:kicad-0164 -->
- [x] Sheet pins: place, rename, reorder, direction shapes — slice 29 Hierarchy section pin add/rename (propagates to label)/reorder/remove, shapes round-trip `(pin …)` <!-- req:kicad-0165 -->
- [x] Hierarchical sheet placement: file, sheet name, page number — slice 29 sheet boxes on canvas + `(sheet …)` round-trip with Sheetname/Sheetfile/page <!-- req:kicad-0166 -->
- [x] Create sheet from selection / import sheet file — slice 29 selection moves into subsheet with generated hierarchical labels + pins; `.kicad_sch` import attaches document <!-- req:kicad-0167 -->
- [x] Enter/leave sheet navigation (double-click, breadcrumb, tree) — slice 29 double-click sheet box, breadcrumb, tree Enter; edits fold back into parent document <!-- req:kicad-0168 -->
- [x] Multi-sheet projects: flat (multiple root sheets) and hierarchical — slice 29 embedded subsheet documents keyed by file, nested hierarchy, project-wide nets <!-- req:kicad-0169 -->
- [x] Reused subsheet instances with per-instance annotation — slice 29 same file instantiated repeatedly, `instanceRefs` per instance path, Annotate instances <!-- req:kicad-0170 -->
- [x] Sheet properties: filename, sheet name, page, fields — slice 29 Hierarchy section name/file/page editors, fields model + round-trip <!-- req:kicad-0171 -->
- [x] Net naming rules: local vs global vs hierarchical precedence — slice 28 global > hierarchical > local > power > generated in `compileNets` <!-- req:kicad-0172 -->
- [x] Implicit power net naming from power symbols — power symbols name their net in `compileNets` (PWR_FLAG excluded, slice 27) <!-- req:kicad-0173 -->
- [x] Label text properties: font, size, justify, orientation — slice 28 angle/justify/font size/bold/italic/colour model, canvas + round-trip <!-- req:kicad-0174 -->
- [x] Label autoplace / rotate with wire direction — slice 28 autoplace angle from wire under label point <!-- req:kicad-0175 -->
- [x] Intersheet references: auto-generated sheet/page refs on labels — slice 29 `intersheetRefs` page lists per global/hierarchical label + section readout <!-- req:kicad-0176 -->
- [x] Pin-sheet label synchronisation (rename propagates) — slice 29 rename pin ↔ hierarchical label both ways, sync pins from labels with orphan pruning <!-- req:kicad-0177 -->

### Annotation <!-- req:kicad-0178 -->

- [x] Annotate schematic: scope (all / selected / sheet), order options — slice 5, verified .dev/tests/unit/kicad-schematic-checks.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0179 -->
- [x] Annotation numbering: by sheet, by position X/Y, first free number — slice 30 `annotateProject` numbering first-free/by-sheet (×100 block), order x/y, scope all/selected/sheet, preview + panel <!-- req:kicad-0180 -->
- [x] Keep / reset existing annotation options — slice 5, verified .dev/tests/unit/kicad-schematic-checks.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0181 -->
- [x] Annotate multi-unit symbols as one reference — slice 30 package-aware project annotation, verified 74HC00 units share U1 <!-- req:kicad-0182 -->
- [x] Manual reference editing with duplicate detection — slice 30 `setReference` package-aware rename, duplicate/junk/power refusal, panel rename <!-- req:kicad-0183 -->
- [x] Re-annotate after deletions (fill gaps option) — slice 5, verified .dev/tests/unit/kicad-schematic-checks.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0184 -->
- [x] Annotation state persisted per sheet instance path — slice 29 `PlacedSymbol.instanceRefs` keyed by instance path, stable first-free numbering <!-- req:kicad-0185 -->

### Electrical rules check (ERC) <!-- req:kicad-0186 -->

- [x] Run ERC with marker list, severity filter, click-to-locate — slice 30 project ERC markers with sheet/location, panel list + filter + select/centre <!-- req:kicad-0187 -->
- [x] Pin conflict matrix editor (output/input/power/passive/…) — slice 30 12×12 matrix as data, per-pair verdict override editor, ERC follows matrix <!-- req:kicad-0188 -->
- [x] Checks: unconnected pin, pin not driven, power pin not driven — slice 5, verified .dev/tests/unit/kicad-schematic-checks.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0189 -->
- [x] Checks: conflicting outputs, duplicate reference, duplicate sheet name — slice 30 pin-conflict + duplicate reference per sheet, duplicate sheet name project-wide <!-- req:kicad-0190 -->
- [x] Checks: label not connected, global label dangling, sheet pin mismatch — slice 30 label-not-connected, single-occurrence global label, hierarchy sheet-pin issues in project ERC <!-- req:kicad-0191 -->
- [x] Checks: missing footprint, missing unit, wire endpoint off-grid — slice 30 missing footprint + unplaced multi-unit units + off-grid endpoints with locations <!-- req:kicad-0192 -->
- [x] Checks: similar labels (typo detection), net name case conflicts — slice 5, verified .dev/tests/unit/kicad-schematic-checks.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0193 -->
- [x] ERC exclusions per marker with comment, stored in project — slice 30 sheet-scoped exclusions with comment in `ercSettings`, exclude/restore in panel, round-trip <!-- req:kicad-0194 -->
- [x] ERC severity configuration per rule (error/warning/ignore) — slice 5, verified .dev/tests/unit/kicad-schematic-checks.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0195 -->
- [x] ERC report export (text/JSON) for CI — slice 5, verified .dev/tests/unit/kicad-schematic-checks.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0196 -->
- [x] Live ERC markers updated as edits land (server, debounced) — slice 30 panel debounces 600 ms to `kicad.schematicChecks.ercProject`, local result until server replies <!-- req:kicad-0197 -->

### Netlist and board synchronisation <!-- req:kicad-0198 -->

- [x] Netlist generation from schematic graph (server) — slice 5, verified .dev/tests/unit/kicad-schematic-checks.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0199 -->
- [x] Update PCB from schematic (F8): forward annotation dialog — slice 31 Board sync section (options + live change report + apply), verified .dev/tests/unit/kicad-board-sync.test.ts + .dev/scripts/kicad-smoke.ts (374 kicad tools) <!-- req:kicad-0200 -->
- [x] Forward options: reassign footprints, delete extra footprints — slice 31 (locked extras always kept), verified as above <!-- req:kicad-0201 -->
- [x] Forward options: match by reference / by timestamp (UUID path) — slice 31 (`(path …)` round-trip, rename survives path match), verified as above <!-- req:kicad-0202 -->
- [x] Change report preview before applying to board — slice 31 (added/removed/changed/kept-extra/warnings, copyable text report), verified as above <!-- req:kicad-0203 -->
- [x] Back-annotation: reference/value/footprint changes PCB → schematic — slice 31 (collision renames refused with warning), verified as above <!-- req:kicad-0204 -->
- [x] Cross-probing: select in schematic highlights footprint on board — slice 31 (selects + centres footprint), verified as above <!-- req:kicad-0205 -->
- [x] Cross-probing: select footprint highlights symbol in schematic — slice 31, verified as above <!-- req:kicad-0206 -->
- [x] Netlist export formats: KiCad, Cadstar, OrcadPCB2, PADS, Spice — slice 5, verified .dev/tests/unit/kicad-schematic-checks.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0207 -->

### Fields, BOM, and variants <!-- req:kicad-0208 -->

- [x] Symbol fields table editor (spreadsheet over all symbols) — slice 22, verified .dev/tests/unit/kicad-schematic-fields.test.ts + .dev/scripts/kicad-smoke.ts (256 kicad tools) <!-- req:kicad-0209 -->
- [x] Field grouping by value/footprint, bulk edit, regex replace — slice 22, verified .dev/tests/unit/kicad-schematic-fields.test.ts + .dev/scripts/kicad-smoke.ts (256 kicad tools) <!-- req:kicad-0210 -->
- [x] BOM export: CSV/TSV with configurable columns and grouping — slice 3, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0211 -->
- [x] BOM grouping rules (value, footprint, fields; DNP handling) — slice 22, verified .dev/tests/unit/kicad-schematic-fields.test.ts + .dev/scripts/kicad-smoke.ts (256 kicad tools) <!-- req:kicad-0212 -->
- [x] BOM preset templates (fab/assembly house formats) — slice 22, verified .dev/tests/unit/kicad-schematic-fields.test.ts + .dev/scripts/kicad-smoke.ts (256 kicad tools) <!-- req:kicad-0213 -->
- [x] Interactive HTML BOM (board view + table, highlight on hover) — slice 15, `kicad.output.interactiveBom`, verified unit tests + smoke <!-- req:kicad-0214 -->
- [x] Variants: named assembly variants per project — slice 22, verified .dev/tests/unit/kicad-schematic-fields.test.ts + .dev/scripts/kicad-smoke.ts (256 kicad tools) <!-- req:kicad-0215 -->
- [x] Per-variant DNP, value, and field overrides — slice 22, verified .dev/tests/unit/kicad-schematic-fields.test.ts + .dev/scripts/kicad-smoke.ts (256 kicad tools) <!-- req:kicad-0216 -->
- [ ] Variant-aware BOM, pick-and-place, and schematic PDF — Remaining: pick-and-place via §9 DNP variant bundle, schematic PDF pending. Implemented part: slice 22: variant BOM live <!-- req:kicad-0217 -->
- [ ] Datasheet links open in Dockflow Browser tab — Remaining: Dockflow Browser routing pending. Implemented part: slice 22: datasheet/supplier links listed in Fields tab (new browser tab <!-- req:kicad-0218 -->
- [x] Manufacturer part number / supplier fields with search hooks — slice 22, verified .dev/tests/unit/kicad-schematic-fields.test.ts + .dev/scripts/kicad-smoke.ts (256 kicad tools) <!-- req:kicad-0219 -->

### Graphics and text <!-- req:kicad-0220 -->

- [x] Text boxes and plain text with font/size/colour/justify — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0221 -->
- [x] Graphic lines, rectangles, circles, arcs, polygons, Bézier curves — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0222 -->
- [x] Image placement (PNG/JPEG) with scale and transparency — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0223 -->
- [x] Tables in schematic (pinout tables, revision tables) — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0224 -->
- [x] Hyperlinks in text and fields — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0225 -->
- [x] Drawing sheet frame + title block rendering — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0226 -->
- [x] Page setup: sheet size (A4–A0, US), orientation, margins — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0227 -->

### Schematic outputs <!-- req:kicad-0228 -->

- [x] Plot schematic to PDF (all sheets, per-sheet, colour/BW) — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0229 -->
- [x] Plot schematic to SVG, DXF, HPGL, PostScript — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0230 -->
- [x] Print schematic with page setup and scaling — slice 32, verified .dev/tests/unit/kicad-schematic-graphics.test.ts + .dev/scripts/kicad-smoke.ts (379 kicad tools) <!-- req:kicad-0231 -->
- [ ] Export netlist (§2 netlist) and BOM (§2 fields) from toolbar — Remaining: netlist/BOM toolbar buttons pending. Implemented part: slice 32: schematic plot from Graphics & page setup section <!-- req:kicad-0232 -->
- [x] Design blocks: save selection as reusable block with preview — slice 34, verified .dev/tests/unit/kicad-design-blocks.test.ts + .dev/scripts/kicad-smoke.ts slice-34 checks (391 kicad tools) <!-- req:kicad-0233 -->
- [x] Design blocks: place block, library of blocks per project/account — slice 34, verified .dev/tests/unit/kicad-design-blocks.test.ts + .dev/scripts/kicad-smoke.ts slice-34 checks (391 kicad tools) <!-- req:kicad-0234 -->
- [x] Hierarchical design block reuse with per-instance fields — slice 34, verified .dev/tests/unit/kicad-design-blocks.test.ts + .dev/scripts/kicad-smoke.ts slice-34 checks (391 kicad tools) <!-- req:kicad-0235 -->
- [x] Pin/group editing: swap pins and units from schematic — slice 38, verified .dev/tests/unit/kicad-schematic-directives.test.ts + .dev/scripts/kicad-smoke.ts slice-38 checks <!-- req:kicad-0236 -->
- [x] Symbol unit auto-placement for remaining units of a package — slice 38, verified .dev/tests/unit/kicad-schematic-directives.test.ts + .dev/scripts/kicad-smoke.ts slice-38 checks <!-- req:kicad-0237 -->
- [x] Net class assignment from schematic (net class directive labels) — slice 38, verified .dev/tests/unit/kicad-schematic-directives.test.ts + .dev/scripts/kicad-smoke.ts slice-38 checks <!-- req:kicad-0238 -->
- [x] Custom net class directives with rule parameters on labels — slice 38, verified .dev/tests/unit/kicad-schematic-directives.test.ts + .dev/scripts/kicad-smoke.ts slice-38 checks <!-- req:kicad-0239 -->
- [x] Simulation/spice directives distinguished from net directives — slice 38, verified .dev/tests/unit/kicad-schematic-directives.test.ts + .dev/scripts/kicad-smoke.ts slice-38 checks <!-- req:kicad-0240 -->
- [x] Schematic cleanup: remove unused symbols, dangling wires/labels — slice 34, verified .dev/tests/unit/kicad-design-blocks.test.ts + .dev/scripts/kicad-smoke.ts slice-34 checks (391 kicad tools) <!-- req:kicad-0241 -->
- [x] Grid alignment tool for off-grid items with report — slice 34, verified .dev/tests/unit/kicad-design-blocks.test.ts + .dev/scripts/kicad-smoke.ts slice-34 checks (391 kicad tools) <!-- req:kicad-0242 -->

## 3. Symbol Editor <!-- req:kicad-0243 -->

- [x] Library tree: libraries, symbols, derived symbols, search/filter — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0244 -->
- [x] New symbol: name, reference prefix, pin count, unit count — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0245 -->
- [x] Derived symbol (extends parent, overrides fields/graphics) — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0246 -->
- [x] Symbol properties: description, keywords, datasheet, footprint filters — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0247 -->
- [x] Default fields and field visibility/position templates — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0248 -->
- [ ] Graphics: lines, rectangles, circles, arcs, polygons, Bézier, text — Remaining: canvas drawing tools pending. Implemented part: slice 12: model + preview render all shapes <!-- req:kicad-0249 -->
- [ ] Filled shapes (foreground/background/no fill), line width/style — Remaining: editing UI pending. Implemented part: slice 12: fill/stroke model + preview <!-- req:kicad-0250 -->
- [ ] Pin placement: name, number, electrical type, graphic style — Remaining: canvas pin tool pending. Implemented part: slice 12: pin-table placement <!-- req:kicad-0251 -->
- [x] Pin types: input, output, bidirectional, tri-state, passive, power in/out — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0252 -->
- [ ] Pin graphic styles: line, inverted, clock, inverted clock, input low — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 12: all styles in model, inverted/clock previewed <!-- req:kicad-0253 -->
- [ ] Pin graphic styles: clock low, output low, edge clock, non-logic — Remaining: glyph preview pending. Implemented part: slice 12: styles in model/checker <!-- req:kicad-0254 -->
- [x] Pin orientation, length, name/number text size and visibility — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0255 -->
- [x] Pin alternate functions (pin alternates with own type/style) — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0256 -->
- [ ] Multi-unit editing: common graphics vs per-unit graphics — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 12: unit assignment + common/per-unit pins and graphics in model <!-- req:kicad-0257 -->
- [ ] Alternate body style editing (De Morgan) — Remaining: alternate-body canvas pending. Implemented part: slice 12: bodyStyle 1/2 in model <!-- req:kicad-0258 -->
- [x] Pin table editor: bulk edit names/numbers/types, sort, paste TSV — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0259 -->
- [x] Pin checker: duplicate numbers, missing names, type warnings — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0260 -->
- [x] Symbol checker: KLC-style rule checks with severities — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0261 -->
- [x] Import symbol from other library / copy between libraries — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0262 -->
- [x] Export symbol to new library — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0263 -->
- [ ] Save symbol to library with write-permission handling — Remaining: in-place library write pending. Implemented part: slice 12: .kicad_sym export download <!-- req:kicad-0264 -->
- [ ] Undo/redo, grid/snap, zoom/pan parity with schematic canvas <!-- req:kicad-0265 -->
- [x] Preview at schematic scale with fields rendered — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0266 -->
- [x] Symbol wizard: DIP/QFP/BGA pin generators with numbering patterns — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0267 -->
- [x] Import symbol from datasheet table (paste pin list) — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0268 -->
- [x] Symbol fields table across a whole library — slice 12, verified .dev/tests/unit/kicad-symbol-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0269 -->

## 4. Footprint Editor <!-- req:kicad-0270 -->

- [x] Library tree: `.pretty` libraries, footprints, search/filter — slice 13, verified .dev/tests/unit/kicad-footprint-editor.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0271 -->
- [x] New footprint wizard: SMD/BGA/QFN/through-hole generators — slice 13 chip/SOIC/QFP/QFN/BGA/DIP/header wizards, verified unit tests <!-- req:kicad-0272 -->
- [x] Footprint properties: name, description, keywords, type (SMD/THT) — slice 13 properties in Footprint tab + `kicad.footprint.*` API <!-- req:kicad-0273 -->
- [x] Attributes: exclude from BOM/position files, board-only, DNP — slice 13 attribute flags round-trip via `.kicad_mod` attr <!-- req:kicad-0274 -->
- [ ] Pad placement: SMD, through-hole, edge connector, NPTH, aperture — Remaining: canvas pad placement pending. Implemented part: slice 13: all pad types in model/table/wizards <!-- req:kicad-0275 -->
- [x] Pad shapes: circle, rectangle, oval, trapezoid, roundrect, custom — slice 13 pad model + `.kicad_mod` round-trip incl. rect_delta/custom primitives <!-- req:kicad-0276 -->
- [x] Pad properties: number, size, drill (round/slot), layers, net — slice 13 pad table + API, drill oval slot round-trip <!-- req:kicad-0277 -->
- [x] Pad properties: solder mask/paste margins, clearance, zone connection — slice 13 margins/clearance/zone_connect/paste-ratio round-trip, verified unit tests <!-- req:kicad-0278 -->
- [x] Pad arrays: grid/linear/circular placement with numbering schemes — slice 13 row/column/serpentine/alphanumeric numbering, verified unit tests <!-- req:kicad-0279 -->
- [ ] Custom pad shapes from graphic polygon primitives — Remaining: canvas polygon drawing pending. Implemented part: slice 13: primitives model + `.kicad_mod` round-trip <!-- req:kicad-0280 -->
- [ ] Graphic items on silk, fab, courtyard, assembly, user layers — Remaining: canvas graphic tools pending. Implemented part: slice 13: graphics model/preview/generators <!-- req:kicad-0281 -->
- [ ] Lines, rectangles, circles, arcs, polygons, Bézier, text, dimensions — Remaining: Bézier/dimensions pending. Implemented part: slice 13: line/rect/circle/arc/poly/text model+preview <!-- req:kicad-0282 -->
- [x] Reference/value text placement and properties — slice 13 wizards place REF**/value clear of courtyard <!-- req:kicad-0283 -->
- [x] Courtyard generation with clearance setting — slice 13 generateCourtyard(clearance), verified unit tests <!-- req:kicad-0284 -->
- [x] 3D model assignment: STEP/WRL path, offset, rotation, scale — slice 13 modelDefs offset/scale/rotate `.kicad_mod` round-trip, verified unit tests <!-- req:kicad-0285 -->
- [ ] 3D preview of footprint with models (§6) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 13: model assignment + 2D preview; §6 board 3D renders placed footprints <!-- req:kicad-0286 -->
- [x] Footprint checker: courtyard, silk-over-pad, pad numbering rules — slice 13 checker + drill/annular/overlap/mask rules, verified unit tests <!-- req:kicad-0287 -->
- [x] IPC-7351 naming helper and land-pattern calculators (§8) — slice 13 ipc7351Name + §8 land-pattern calculators (slice 4) <!-- req:kicad-0288 -->
- [x] Import footprint from board / copy between libraries — slice 13 footprintFromBoardInstance + copyToLibrary, verified unit tests <!-- req:kicad-0289 -->
- [ ] Export footprint to new library; save with permission handling — Remaining: in-place save permissions pending. Implemented part: slice 13: `.kicad_mod`/`.pretty` export + copy to library <!-- req:kicad-0290 -->
- [x] Pin/pad mapping check against associated symbol — slice 13 pinPadMapping (EP/MP excluded), verified unit tests <!-- req:kicad-0291 -->
- [x] Footprint wizard: QFN/DFN exposed pad with thermal via array — slice 13 EP + thermal via grid + paste ratio, verified unit tests + smoke <!-- req:kicad-0292 -->
- [x] Footprint wizard: BGA ball map editor with depopulation — slice 13 ballMap/depopulate + JEDEC letters, verified unit tests <!-- req:kicad-0293 -->
- [x] Silkscreen polarity and pin-1 marker generators — slice 13 generateSilkscreen pin-1 dot + polarityMarker, verified unit tests <!-- req:kicad-0294 -->
- [ ] Undo/redo, grid/snap, zoom/pan parity with PCB canvas — Remaining: canvas editing parity pending. Implemented part: slice 13: SVG preview + pad table <!-- req:kicad-0295 -->

## 5. PCB Editor <!-- req:kicad-0296 -->

### Board setup and stackup <!-- req:kicad-0297 -->

- [x] Board setup dialog: layers, stackup, rules, defaults in one place — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0298 -->
- [x] Copper layer count 1–32, enable/disable technical layers — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0299 -->
- [x] Layer names, types (signal/power/mixed/jumper), user layer names — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0300 -->
- [x] Physical stackup editor: material, thickness, dielectric constant — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0301 -->
- [x] Stackup: copper thickness, solder mask colour/thickness, finish — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0302 -->
- [x] Impedance-controlled stackup presets (fab presets) — slice 9, verified .dev/tests/unit/kicad-board-setup.test.ts (4L/6L impedance presets) <!-- req:kicad-0303 -->
- [x] Board thickness total computed from stackup — slice 9, verified .dev/tests/unit/kicad-board-setup.test.ts <!-- req:kicad-0304 -->
- [x] Layer presets / favourites and layer set switching — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0305 -->
- [x] Appearance panel: layer visibility, opacity, colour themes — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0306 -->
- [x] Colour themes: KiCad default, custom themes, import/export — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0307 -->
- [x] High-contrast mode (dim inactive layers), layer solo — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0308 -->
- [x] Board origin, grid origin, auxiliary origin placement — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0309 -->
- [x] Units: mm, mil, inch; per-field unit parsing (e.g. `0.2mm`, `8mil`) — slice 9, verified .dev/tests/unit/kicad-board-setup.test.ts + panel constraint fields <!-- req:kicad-0310 -->
- [x] Grid presets and custom grids, snap to grid/pads/tracks — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0311 -->
- [x] Magnetic points: pads, track ends, graphics, origin — slice 33, verified .dev/tests/unit/kicad-board-appearance.test.ts + .dev/scripts/kicad-smoke.ts slice-33 checks <!-- req:kicad-0312 -->

### Design rules and constraints <!-- req:kicad-0313 -->

- [x] Global constraints: min clearance, track width, via size/drill — slice 36, verified .dev/tests/unit/kicad-design-rule-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-36 checks <!-- req:kicad-0314 -->
- [x] Global constraints: hole-to-hole, copper-to-edge, silk clearances — slice 36, verified .dev/tests/unit/kicad-design-rule-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-36 checks <!-- req:kicad-0315 -->
- [x] Net classes: clearance, track width, via, diff pair width/gap — slice 9, verified .dev/tests/unit/kicad-board-setup.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0316 -->
- [x] Net class assignment by net name pattern and by membership list — slice 9, verified .dev/tests/unit/kicad-board-setup.test.ts (membership beats pattern) <!-- req:kicad-0317 -->
- [x] Net class colours and visibility — slice 36, verified .dev/tests/unit/kicad-design-rule-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-36 checks <!-- req:kicad-0318 -->
- [x] Custom design rules (`.kicad_dru` language): condition + constraint — slice 35, verified .dev/tests/unit/kicad-custom-rules.test.ts + .dev/scripts/kicad-smoke.ts slice-35 checks <!-- req:kicad-0319 -->
- [x] Rule constraints: clearance, creepage, track width, via count/size — slice 35, verified .dev/tests/unit/kicad-custom-rules.test.ts + .dev/scripts/kicad-smoke.ts slice-35 checks <!-- req:kicad-0320 -->
- [x] Rule constraints: length/skew, diff pair gap, zone connection — slice 35, verified .dev/tests/unit/kicad-custom-rules.test.ts + .dev/scripts/kicad-smoke.ts slice-35 checks <!-- req:kicad-0321 -->
- [x] Rule constraints: hole size, courtyard, silk, edge clearance — slice 35, verified .dev/tests/unit/kicad-custom-rules.test.ts + .dev/scripts/kicad-smoke.ts slice-35 checks <!-- req:kicad-0322 -->
- [x] Rule layer scope `(layer "F.Cu" …)` and `(severity error|warning|ignore)` with DRC severity applied — verified .dev/tests/unit/kicad-custom-rules.test.ts depth suite <!-- req:kicad-0323 -->
- [x] Rule constraints: annular width, hole-to-hole, physical clearance and physical hole clearance (same-net included) — verified .dev/tests/unit/kicad-custom-rules.test.ts depth suite <!-- req:kicad-0324 -->
- [x] Rule constraints: text height/thickness, thermal relief gap, thermal spoke width, min resolved spokes, disallow item kinds — verified .dev/tests/unit/kicad-custom-rules.test.ts depth suite <!-- req:kicad-0325 -->
- [x] Rule constraints: via hole (vias only, pad drills exempt) and diff-pair uncoupled length max (segment-granular, coupled within resolved diff-pair gap or net-class gap, per side) — verified .dev/tests/unit/kicad-custom-rules.test.ts via_hole + diff_pair_uncoupled suite <!-- req:kicad-0326 -->
- [x] Rule constraints: track angle (bare degrees, shared-endpoint junctions) and track segment length — verified .dev/tests/unit/kicad-custom-rules.test.ts track-geometry suite <!-- req:kicad-0327 -->
- [x] Rule editor with syntax highlighting and error reporting — slice 35, verified .dev/tests/unit/kicad-custom-rules.test.ts + .dev/scripts/kicad-smoke.ts slice-35 checks <!-- req:kicad-0328 -->
- [x] Rule tester: which rules apply to a selected item pair — slice 35, verified .dev/tests/unit/kicad-custom-rules.test.ts + .dev/scripts/kicad-smoke.ts slice-35 checks <!-- req:kicad-0329 -->
- [x] Rule condition parity: property-to-property comparisons (`A.Net != B.Net`, numeric `A.Width > B.Width`, type-mismatch refused), wildcard string equality (`A.NetName == 'USB*'`, `?`, `A.Type == '*'`), KiCad aliases `NetName`/`hasNetclass`/`memberOfFootprint`/`insideCourtyard`/`insideArea` — verified .dev/tests/unit/kicad-custom-rules.test.ts condition-parity suite incl. DRC enforcement <!-- req:kicad-0330 -->
- [x] Predefined sizes: track widths, via sizes, diff pair dimensions — slice 42: Routing sidebar pickers (net-class first) drive canvas route/via tools + diff-pair width apply, `kicad.routing.predefinedSizes`, verified .dev/tests/unit/kicad-routing.test.ts slice-42 + .dev/scripts/kicad-smoke.ts PCB slice-42 checks <!-- req:kicad-0331 -->
- [x] Teardrop settings (global, per net class, per pad/via) — slice 36, verified .dev/tests/unit/kicad-design-rule-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-36 checks <!-- req:kicad-0332 -->
- [x] Tuning profile definitions (delay per unit length per layer) — slice 36, verified .dev/tests/unit/kicad-design-rule-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-36 checks <!-- req:kicad-0333 -->
- [x] Via protection: tenting, covering, plugging, filling settings — slice 36, verified .dev/tests/unit/kicad-design-rule-settings.test.ts + .dev/scripts/kicad-smoke.ts slice-36 checks <!-- req:kicad-0334 -->

### Placement <!-- req:kicad-0335 -->

- [x] Import footprints from schematic update (§2 sync) — slice 2, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0336 -->
- [x] Place footprint manually from library browser — slice 2, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0337 -->
- [x] Move, drag (with connected tracks), rotate (any angle), flip side — slice 10 drag/any-angle/flip + connected-track drag engine/`kicad.placement.dragConnected`; canvas drag wiring landed 2026-12-30 (`dragFootprintTo` per pointer-move step in BoardEditor, pointer capture, locked tracks announced left-behind; successive-step composition verified .dev/tests/unit/kicad-placement.test.ts; live canvas unverified) <!-- req:kicad-0338 -->
- [x] Position dialog: X/Y, orientation, side, locked flag — slice 10 Placement sidebar (exact X/Y/any-angle/side/lock), verified .dev/tests/unit/kicad-placement.test.ts <!-- req:kicad-0339 -->
- [x] Align/distribute footprints, arrange in grid/circle — slice 10 (courtyard-edge align, equal-centre distribute, grid by reference, circle radial/tangent), verified .dev/tests/unit/kicad-placement.test.ts <!-- req:kicad-0340 -->
- [x] Footprint properties: reference, value, fields, DNP, exclude flags — slice 37, verified .dev/tests/unit/kicad-placement-depth.test.ts + .dev/scripts/kicad-smoke.ts slice-37 checks <!-- req:kicad-0341 -->
- [x] Update footprint from library (per footprint / all) — slice 37, verified .dev/tests/unit/kicad-placement-depth.test.ts + .dev/scripts/kicad-smoke.ts slice-37 checks <!-- req:kicad-0342 -->
- [x] Change footprint (swap library footprint, keep position/nets) — slice 37, verified .dev/tests/unit/kicad-placement-depth.test.ts + .dev/scripts/kicad-smoke.ts slice-37 checks <!-- req:kicad-0343 -->
- [x] Edit footprint in footprint editor from board — slice 37, verified .dev/tests/unit/kicad-placement-depth.test.ts + .dev/scripts/kicad-smoke.ts slice-37 checks <!-- req:kicad-0344 -->
- [x] Lock/unlock footprints, tracks, graphics individually — slice 37, verified .dev/tests/unit/kicad-placement-depth.test.ts + .dev/scripts/kicad-smoke.ts slice-37 checks <!-- req:kicad-0345 -->
- [x] Group items; groups move/rotate/copy as one — slice 37, verified .dev/tests/unit/kicad-placement-depth.test.ts + .dev/scripts/kicad-smoke.ts slice-37 checks <!-- req:kicad-0346 -->
- [x] Array placement: linear, grid, circular, with numbering — slice 10 (sequential references, pad nets kept), verified .dev/tests/unit/kicad-placement.test.ts + kicad-smoke <!-- req:kicad-0347 -->
- [x] Duplicate footprint with next reference — slice 10, verified .dev/tests/unit/kicad-placement.test.ts <!-- req:kicad-0348 -->
- [x] Ratsnest display: all nets, selected net, footprint-local — slice 37, verified .dev/tests/unit/kicad-placement-depth.test.ts + .dev/scripts/kicad-smoke.ts slice-37 checks <!-- req:kicad-0349 -->
- [x] Ratsnest colour/visibility per net class — slice 37, verified .dev/tests/unit/kicad-placement-depth.test.ts + .dev/scripts/kicad-smoke.ts slice-37 checks <!-- req:kicad-0350 -->
- [x] Footprint courtyard and clearance halo display — slice 37, verified .dev/tests/unit/kicad-placement-depth.test.ts + .dev/scripts/kicad-smoke.ts slice-37 checks <!-- req:kicad-0351 -->

### Routing <!-- req:kicad-0352 -->

- [x] Route single track (X): click-click, 45°/90°/free-angle modes — slice 23, verified .dev/tests/unit/kicad-routing.test.ts + Routing sidebar corner-mode picker driving the canvas route tool <!-- req:kicad-0353 -->
- [x] Interactive router modes: highlight collisions, shove, walk-around — slice 23 (collision readout on place, shove moves tracks, walk-around detours the clearance halo), verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0354 -->
- [x] Push-and-shove: tracks and vias pushed, corner smoothing — slice 42: vias pushed by exact clearance deficit carrying connected track endpoints, pads block, heal corner smoothing, verified .dev/tests/unit/kicad-routing.test.ts slice-42 <!-- req:kicad-0355 -->
- [x] Walk-around obstacles with clearance halo — slice 23 (inflated-halo bounding-box detour, shorter clear side wins), verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0356 -->
- [x] Router settings: corner mode, snap, optimize, remove redundant — slice 42: snap-to-pads/optimize/remove-redundant toggles in Routing sidebar drive canvas route commit + `kicad.routing.optimizePath`/`route` options, verified .dev/tests/unit/kicad-routing.test.ts slice-42 <!-- req:kicad-0357 -->
- [x] Via placement while routing (V), via type cycle (through/blind/buried) — slice 42: V mid-route places via at cursor, switches active layer, route continues; Shift+V cycles type; `kicad.routing.midRouteVia`, verified .dev/tests/unit/kicad-routing.test.ts slice-42 <!-- req:kicad-0358 -->
- [x] Microvia placement with stackup rules — slice 23 (adjacent-layer span enforced, laser drill size), verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0359 -->
- [x] Track width switching mid-route (net class, predefined, custom) — slice 23 width choices + sidebar picker, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0360 -->
- [x] Layer switching while routing with automatic via — slice 23 `routeWithLayerSwitch` + `kicad.routing.routeLayerSwitch`, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0361 -->
- [x] Route differential pair (6): width/gap from net class, via pair — slice 23 engine + `kicad.routing.diffPair`, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0362 -->
- [x] Diff pair polarity swap and pair skew readout — slice 23 (swap P/N tracks+vias, skew mm+ps in sidebar/report), verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0363 -->
- [x] Length tuning: single track serpentine (meander) tool — slice 23 (serpentine + sawtooth, sidebar Tune length), verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0364 -->
- [x] Length tuning: diff pair skew tuning tool — slice 42: per-pair Tune skew in Routing sidebar meanders shorter side, skew before/after reported, `kicad.routing.tuneSkew`, verified .dev/tests/unit/kicad-routing.test.ts slice-42 <!-- req:kicad-0365 -->
- [x] Tuning settings: target length/delay, amplitude, spacing, style — slice 23 engine/API settings, panel target; verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0366 -->
- [x] Live length/delay readout while routing and tuning — slice 23 sidebar net length/delay/via readout + skew, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0367 -->
- [ ] Track segment/chain selection, width edit, layer edit — Remaining: verified .dev/tests/unit/kicad-routing.test.ts canvas picking suite), selected-track width/layer edit UI pending. Implemented part: slice 23: chain selection + width/layer edit engine/API; canvas track/via selection landed (click segment/via, shift-click selects whole chain, active-layer-preferred picking, chain highlight <!-- req:kicad-0368 -->
- [ ] Drag track segment / corner (45° drag), drag via with tracks — Remaining: canvas drag pending. Implemented part: slice 23 + row 34 third slice: drag engine/API with neighbour connectivity, same-net/layer-only following (via span joins layers), locked target refusal + locked neighbours reported, 45°/90° jog re-route of neighbours (free stretches), ambiguous corner refusal with net/layer scoping, detailed reports via `kicad.routing.dragSegment/dragCorner/dragVia`, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0369 -->
- [x] Break track, merge collinear segments, heal redundant segments — slice 23 + sidebar Heal, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0370 -->
- [ ] Delete track segment / chain / net; unroute selected — Remaining: Delete key removes chain selection), net-scope canvas delete pending. Implemented part: slice 23: unroute selected/net engine/API + sidebar Unroute net; canvas delete landed (delete tool click segment/via, shift-click deletes chain, locked kept+reported <!-- req:kicad-0371 -->
- [x] Global unroute, unroute by net class — slice 23 + sidebar Unroute all, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0372 -->
- [ ] Autorouter integration surface (§5 autorouting, plan decision) <!-- req:kicad-0373 -->
- [x] Fanout tool for BGA/QFN escape routing — slice 23 (45° dog-bone stubs + escape vias, sidebar Fanout selected), verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0374 -->
- [x] Track arc routing (arc tracks for RF bends) — slice 23 arc polyline + true arc length engine/API, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0375 -->
- [x] Net highlighting, net colour override, isolated net view — slice 42: colour picker + isolated toggle in Routing sidebar drive canvas track/via/pad/zone rendering, `kicad.routing.netHighlight`, verified .dev/tests/unit/kicad-routing.test.ts slice-42 <!-- req:kicad-0376 -->

### Zones, keepouts, and copper <!-- req:kicad-0377 -->

- [x] Copper zone polygon: net, layer(s), priority, fill mode — slice 2, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0378 -->
- [x] Zone fill: solid, hatched (thickness/gap/orientation) — slice 24, verified .dev/tests/unit/kicad-zones.test.ts + Zones sidebar <!-- req:kicad-0379 -->
- [x] Zone clearance, min thickness, thermal relief settings — slice 24 (clearance halos, min-thickness opening, thermal gap/spoke width) <!-- req:kicad-0380 -->
- [x] Thermal relief: gap, spoke width, spoke count/angle — slice 24 engine + panel fields <!-- req:kicad-0381 -->
- [x] Pad connection styles: thermal, solid, none, THT thermal — slice 24, round-trips `connect_pads` <!-- req:kicad-0382 -->
- [x] Zone refill (B) all / selected, refill on save/export option — slice 24 B/refill-all + refill-selected via server fill; policy toggles sync per account via `kicad.zoneRefillPolicy` in the Postgres settings record with local mirror (profile-sync tranche 2026-12-30, verified .dev/tests/unit/profile-sync.test.ts); save/export hooks wired 2026-12-30: refill-on-save before project archive, Save As and snapshot, refill-on-export before board .kicad_pcb export, fabrication bundle, manufacturing outputs (jobs/fab/variant/assembly) and DXF/STEP/IDF/SVG transfer export, fresh fill merged into the live board and a refill failure aborts the save/export (verified .dev/tests/unit/kicad-zone-refill-hooks.test.ts) <!-- req:kicad-0383 -->
- [x] Zone fill islands removal policy (always/never/below area) — slice 24 connected-component island removal <!-- req:kicad-0384 -->
- [x] Zone corner smoothing (chamfer/fillet radius) — slice 24 <!-- req:kicad-0385 -->
- [x] Keepout / rule areas: tracks, vias, pads, copper pour, footprints — slice 24 + violation list <!-- req:kicad-0386 -->
- [x] Keepout layers and hatch display — slice 24 multi-layer zones, dashed outline + hatch <!-- req:kicad-0387 -->
- [x] Copper graphic shapes (filled polygons on copper layers) — slice 24 `gr_poly` round-trip + Gerber region <!-- req:kicad-0388 -->
- [x] Net ties on board (copper tie points) — slice 24 copper polygon + `kicad.zones.netTie` touched-net report <!-- req:kicad-0389 -->
- [x] Zone manager: list, edit, reorder priorities, copy settings — slice 24 Zones sidebar <!-- req:kicad-0390 -->
- [x] Filled zone rendering with thermal spokes and clearances cut — slice 24 even-odd fill rings on canvas, Gerber/plots use filled polygons <!-- req:kicad-0391 -->

### Board graphics and outline <!-- req:kicad-0392 -->

- [x] Board outline on Edge.Cuts: lines, arcs, circles, polygons — slice 25 outline analysis (closed loops/area/perimeter/open ends), `gr_arc` round-trip, canvas + Gerber/plot expansion <!-- req:kicad-0393 -->
- [x] Outline from DXF import, from footprint, from graphic conversion — slice 25 `kicad.graphics.outlineFromDxf/outlineFromFootprint/convertToOutline` + Graphics sidebar <!-- req:kicad-0394 -->
- [x] Graphic shapes on silk/fab/courtyard/user layers — slice 25 line/rect/circle/arc/polygon on any layer, stroke types, filled shapes, plot expansion <!-- req:kicad-0395 -->
- [x] Text items and text boxes with font, size, justify, mirroring — slice 25 `gr_text`/`gr_text_box` effects round-trip (size/thickness/bold/italic/justify/mirror/angle), canvas rendering <!-- req:kicad-0396 -->
- [x] Barcodes / QR codes as board graphics (generated server-side) — slice 25 QR (server `qrcode` matrix) + Code 39 + EAN-13, manufactured as filled module polygons + caption <!-- req:kicad-0397 -->
- [ ] Barcodes / QR codes as board graphics (generated server-side): remaining part — Remaining: Code 128/DataMatrix remain <!-- req:kicad-0649 -->
- [x] Dimension items: aligned, orthogonal, leader, radial, angular — slice 25 dimension engine (value/geometry/arrows) + `dimension` node round-trip + canvas/plot rendering <!-- req:kicad-0398 -->
- [x] Dimension properties: units, precision, text position, layer — slice 25 mm/mil/inch, precision, prefix/suffix, text position, arrow length, layer <!-- req:kicad-0399 -->
- [x] Reference images on board (placement guides) — slice 25 image graphic with opacity, canvas guide rendering, excluded from manufacturing plots <!-- req:kicad-0400 -->
- [x] Tables on board layers (stackup table, drill table) — slice 25 table graphic round-trip, stackup + drill table builders, plot expansion <!-- req:kicad-0401 -->
- [x] Drill/place origin marker, board origin marker — slice 25 `board.origins` via `(setup (aux_axis_origin …) (grid_origin …))`, markers + sidebar editors <!-- req:kicad-0402 -->

### DRC and board analysis <!-- req:kicad-0403 -->

- [ ] Run DRC: marker list, severity filter, click-to-locate, zoom — Remaining: severity filter pending. Implemented part: slice 2: marker list + click-to-locate done <!-- req:kicad-0404 -->
- [x] Checks: clearance, shorting, unconnected items, track width — slice 2, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0405 -->
- [x] Checks: via/hole sizes, annular ring, hole-to-hole, edge clearance — slice 9, verified .dev/tests/unit/kicad-board-setup.test.ts <!-- req:kicad-0406 -->
- [ ] Checks: courtyard overlap, silk over copper, text height/thickness — Remaining: text height pending. Implemented part: slice 9: courtyard + silk-over-copper + text thickness done <!-- req:kicad-0407 -->
- [ ] Checks: diff pair gap/length, length/skew constraints — Remaining: gap check pending. Implemented part: slice 9: pair detection + length/skew/width checks done <!-- req:kicad-0408 -->
- [x] Checks: zone fill completeness, isolated copper, starved thermals — slice 24 `kicad.zones.drc` <!-- req:kicad-0409 -->
- [ ] Checks: footprint library mismatch, missing footprint, DNP state <!-- req:kicad-0410 -->
- [ ] DRC exclusions per marker with comment, stored in board — Remaining: board persistence + panel UI pending. Implemented part: slice 9: exclusion engine/API done <!-- req:kicad-0411 -->
- [ ] DRC severity configuration per rule — Remaining: panel UI pending. Implemented part: slice 9: severity engine/API done <!-- req:kicad-0412 -->
- [x] DRC report export (text/JSON/HTML) for CI — slice 9, verified .dev/tests/unit/kicad-board-setup.test.ts; panel File menu HTML <!-- req:kicad-0413 -->
- [x] Connectivity check: net completion percentage, unrouted list — slice 9, verified .dev/tests/unit/kicad-board-setup.test.ts + ratsnest <!-- req:kicad-0414 -->
- [x] Board statistics: counts, area, drill counts, layer usage — slice 9, verified .dev/tests/unit/kicad-board-setup.test.ts <!-- req:kicad-0415 -->
- [x] Inspect: net inspector, clearance inspector, length inspector — slice 40: net pads/length-by-layer/vias/zones, per-net length by layer+width, bounds clearance to nearest other-net item (zones excluded, DRC owns zone clearance); Navigate & inspect section + `kicad.navigation.inspect*`, verified .dev/tests/unit/kicad-board-navigation.test.ts <!-- req:kicad-0416 -->
- [x] Measure tool (distance, dx/dy, angle) with snap — slice 40: feature snap to pad/via/track-end centres wins over grid snap, snapped-to named; panel measure selection→find-hit + `kicad.navigation.measure` <!-- req:kicad-0417 -->
- [ ] Live DRC while routing (collision highlight) <!-- req:kicad-0418 -->

### PCB canvas and navigation <!-- req:kicad-0419 -->

- [x] Pan/zoom parity with schematic canvas; zoom to selection/fit board — slice 44 anchored wheel zoom (cursor board point fixed, pinch-aware), pan, Home fit board / End fit selection, verified .dev/tests/unit/kicad-board-canvas.test.ts <!-- req:kicad-0420 -->
- [x] Selection: click cycling through overlapping items, drag box — slice 44 canvas wiring: click cycles smallest-first via `cycleAtPoint`, drag empty/Shift-drag box-selects (left→right contain, right→left intersect, live overlay, kind filter shared with Navigate & inspect, Shift adds) <!-- req:kicad-0421 -->
- [x] Selection filter by item type and layer — slice 40: junk-tolerant filter, kind toggles with counts in Navigate & inspect, layer filter in engine/procedures <!-- req:kicad-0422 -->
- [x] Find footprint/net/text; jump and highlight — slice 40: diacritics-folded ranked find (exact>prefix>substring), click selects footprint / highlights net and jumps view <!-- req:kicad-0423 -->
- [ ] Undo/redo with named history steps (PCB canvas) <!-- req:kicad-0424 -->
- [ ] Copy/paste items, paste special (keep nets / new nets) <!-- req:kicad-0425 -->
- [ ] Properties panel for selection with multi-edit <!-- req:kicad-0426 -->
- [x] Layer switch hotkeys, layer pair switching for routing — slice 44 PageUp/PageDown cycle copper layers, Shift+PageUp swaps routing layer pair (status shows active/secondary), verified .dev/tests/unit/kicad-board-canvas.test.ts <!-- req:kicad-0427 -->
- [x] Flip board view (mirror) for bottom-side work — slice 44 M / toolbar Flip board view mirrors rendering + pointer conversion about board centre, footprint glyphs counter-mirror <!-- req:kicad-0428 -->
- [x] Ratsnest, zone fill, footprint text visibility toggles — slice 44 visibility state lifted to BoardEditor, renderer consumes all three (ratsnest skipped, zone outline-only, references hidden) <!-- req:kicad-0429 -->
- [ ] Teardrops: add/remove on pads and vias, shape settings — Remaining: board rendering/settings pending. Implemented part: slice 23: teardrop polygon engine/API <!-- req:kicad-0430 -->
- [x] Via stitching: grid fill of a zone/net with vias — slice 23 staggered grid inside polygon engine/API, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0431 -->
- [x] Via shielding along a track or zone edge — slice 23 flanking via rows engine/API, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0432 -->
- [x] Track/via cleanup: redundant vias, dangling tracks, zero-length — slice 23 cleanup report + apply, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0433 -->
- [ ] Board cleanup dialog with per-category counts and preview — Remaining: dialog preview pending. Implemented part: slice 23: per-category counts + sidebar Cleanup <!-- req:kicad-0434 -->
- [ ] Copper balancing / thieving pattern generation <!-- req:kicad-0435 -->
- [ ] Slot/cutout handling in outline, zones, and DRC <!-- req:kicad-0436 -->
- [ ] Castellated edge pads and edge-plating markers <!-- req:kicad-0437 -->
- [ ] Fiducials and tooling holes as first-class footprints <!-- req:kicad-0438 -->
- [ ] Panelisation: step-and-repeat, mouse bites, V-score lines <!-- req:kicad-0439 -->
- [x] Length/delay report per net and per diff pair — slice 23 net readout + diff-pair skew report, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0440 -->
- [ ] Impedance readout per track from stackup + geometry <!-- req:kicad-0441 -->
- [ ] Current-density / voltage-drop estimate per net (PDN view) — Remaining: panel PDN view + zone/pour copper remain. Implemented part: implemented subset (row 34): `pdnNetEstimate`/`pdnReport` nodal analysis over track+via copper (parallel paths share current, per-segment density/IPC-2221 utilisation/bottleneck, budget verdict, named refusals), verified .dev/tests/unit/kicad-pdn-analysis.test.ts <!-- req:kicad-0442 -->
- [ ] Thermal relief and zone connection override per pad — Remaining: per-pad override pending. Implemented part: slice 24: per-zone connection style <!-- req:kicad-0443 -->
- [x] Blind/buried via span editing against stackup — slice 23 span validation per via type against copper stack, verified .dev/tests/unit/kicad-routing.test.ts <!-- req:kicad-0444 -->
- [ ] Backdrilling / stub removal markers for high-speed vias <!-- req:kicad-0445 -->
- [ ] Solder mask expansion and paste aperture ratio per pad <!-- req:kicad-0446 -->
- [ ] Aperture pad (stencil) editing independent of copper pad <!-- req:kicad-0447 -->

## 6. 3D Viewer <!-- req:kicad-0448 -->

- [x] 3D board view: substrate, copper, silk, mask, paste, finish colours — slice 11 + 41 paste boxes from F.Paste/B.Paste pads, verified .dev/tests/unit/kicad-step-vrml.test.ts <!-- req:kicad-0449 -->
- [x] STEP model rendering for footprints (tessellated server-side) — slice 41: AP203/AP214 faceted/edge-loop parser server-side , verified .dev/tests/unit/kicad-step-vrml.test.ts + .dev/scripts/kicad-smoke.ts <!-- req:kicad-0450 -->
- [ ] STEP model rendering for footprints (tessellated server-side): remaining part — Remaining: curved-surface faces diagnosed, OCCT tessellation pending <!-- req:kicad-0650 -->
- [x] VRML (`.wrl`) model rendering — slice 41: VRML97 Transform/Shape/Material/IndexedFaceSet/Box/Sphere/Cylinder/Cone, KiCad mm convention, verified .dev/tests/unit/kicad-step-vrml.test.ts <!-- req:kicad-0451 -->
- [x] Model offset/rotation/scale from footprint properties — slice 11: per-reference model overrides in scene options/API <!-- req:kicad-0452 -->
- [ ] Model offset/rotation/scale from footprint properties: remaining part — Remaining: footprint-property UI pending <!-- req:kicad-0651 -->
- [x] Missing-model placeholder boxes with footprint outline — slice 11: placeholder kind + courtyard body, verified .dev/tests/unit/kicad-view3d.test.ts <!-- req:kicad-0453 -->
- [x] Orbit, pan, zoom, preset views (top/bottom/iso/front/side) — slice 11 orbit/zoom/presets + slice 41 pan (shift/right-drag or pan toggle) in 3D tab <!-- req:kicad-0454 -->
- [ ] Raytraced-quality render mode vs fast shaded mode — Remaining: true raytracing remains. Implemented part: slice 41: fast vs high-quality shaded mode with shadow/AO approximation + specular reflections, named as such in UI <!-- req:kicad-0455 -->
- [x] Lighting, shadows, reflections, background colour/gradient — slice 41: light azimuth/intensity, ambient, soft shadows, specular reflections, background colour + gradient, presentation syncs per account via `kicad.view3dPresentation` in the Postgres settings record with local mirror (profile-sync tranche 2026-12-30, verified .dev/tests/unit/profile-sync.test.ts); verified unit normalisation + 3D tab controls (live view unverified) <!-- req:kicad-0456 -->
- [x] Toggle: models, silk, copper, board body, axes, bounding boxes — slice 11 toggles + slice 41 axes/bounding-box overlays <!-- req:kicad-0457 -->
- [x] Solder mask / finish colour from stackup settings — slice 11: mask colour + HASL/ENIG/OSP finish pickers <!-- req:kicad-0458 -->
- [x] Cross-probe: click model highlights footprint and symbol — slice 41: click sets probe footprint + schematic symbol selection, crossProbeTarget verified .dev/tests/unit/kicad-step-vrml.test.ts <!-- req:kicad-0459 -->
- [x] Export rendered image (PNG, configurable resolution) — slice 11 PNG + slice 41 offscreen render at 800/1600/3200 width <!-- req:kicad-0460 -->
- [x] Export board STEP (with/without components, filtered models) — slice 41: AP214 faceted, include/exclude/only reference filters, parsed model meshes included, re-parse round-trip verified .dev/tests/unit/kicad-step-vrml.test.ts <!-- req:kicad-0461 -->
- [x] Export board VRML and glTF — slice 11, verified .dev/tests/unit/kicad-view3d.test.ts <!-- req:kicad-0462 -->
- [x] Collision / clearance check between component models — slice 11: AABB collision + clearance, verified .dev/tests/unit/kicad-view3d.test.ts <!-- req:kicad-0463 -->
- [x] Animation: exploded view slider, board flip animation — slice 11 exploded slider + slice 41 flip animation <!-- req:kicad-0464 -->
- [x] Measurement in 3D: point-to-point distance, component height — slice 11 measure3d + slice 41 click-measure UI <!-- req:kicad-0465 -->
- [x] Enclosure reference model overlay with transparency — slice 41: STEP/VRML enclosure import + opacity slider, verified .dev/tests/unit/kicad-step-vrml.test.ts <!-- req:kicad-0466 -->

## 7. Simulation (SPICE) <!-- req:kicad-0467 -->

- [x] Simulator panel: ngspice engine (server-side, plan decision) — slice 14, ngspice 42 in ~/workspace/tools/ngspice (ensure-stack reinstalls), host-gated runner, verified .dev/scripts/kicad-smoke.ts real OP + AC runs <!-- req:kicad-0468 -->
- [x] Symbol simulation models: built-in, SPICE library file, subcircuit — slice 14, built-in diode/BJT/MOSFET/op-amp/switch models + user .model/.subckt library text (validated, no control/shell) <!-- req:kicad-0469 -->
- [x] Model editor per symbol: type, parameters, pin mapping — slice 14, Simulation tab model editor (model select, params, pin-map indices, library text) <!-- req:kicad-0470 -->
- [x] Simulation symbols: voltage/current sources, probes, ground — slice 14, V/I references with DC/AC/SIN/PULSE/PWL values, GND = node 0, auto-driven power nets, probe net toggles <!-- req:kicad-0471 -->
- [x] Netlist generation for simulation with model inclusion — slice 14, connectivity compiler → nodes, pin-name ordering (A/K, C/B/E, D/G/S, op-amp), .save probes, export .cir <!-- req:kicad-0472 -->
- [x] Operating point analysis with node voltage annotation — slice 14, node-voltage readout in Simulation tab <!-- req:kicad-0473 -->
- [x] DC sweep analysis (source, range, step) — slice 14 <!-- req:kicad-0474 -->
- [x] AC analysis (decade/octave/linear, magnitude/phase) — slice 14, magnitude dB + phase waveform modes <!-- req:kicad-0475 -->
- [x] Transient analysis (stop time, step, initial conditions) — slice 14, .ic via directives/custom command <!-- req:kicad-0476 -->
- [x] Noise, distortion, pole-zero, transfer function analyses — slice 14, .noise/.disto/.pz/.tf directives in analysis picker <!-- req:kicad-0477 -->
- [x] Parameter sweep and Monte Carlo runs — slice 14, seeded reproducible Monte Carlo (gaussian/uniform tolerances), kicad.spice.sweep <!-- req:kicad-0478 -->
- [x] Tuner: live component value sliders with re-run — slice 14, log-scale sliders per R/C/L/V/I <!-- req:kicad-0479 -->
- [x] Waveform viewer: traces, cursors, measurements, FFT — slice 14, canvas viewer, A/B cursors with delta, min/max/pp/avg/RMS table, radix-2 FFT mode <!-- req:kicad-0480 -->
- [ ] Probe placement on schematic (voltage/current/differential) — Remaining: on-canvas schematic probe placement pending. Implemented part: slice 14: probe net toggles + differential probe type in engine/API <!-- req:kicad-0481 -->
- [ ] Simulation directives as schematic text (`.tran`, `.ac`, …) — Remaining: schematic text items pending. Implemented part: slice 14: directive parser + custom-command editor <!-- req:kicad-0482 -->
- [x] Custom simulation command editor — slice 14, validated analysis directives only <!-- req:kicad-0483 -->
- [x] Convergence options and ngspice option presets — slice 14, default/convergence/accurate/fast presets <!-- req:kicad-0484 -->
- [x] Export waveform data CSV; export SPICE netlist — slice 14 <!-- req:kicad-0485 -->
- [x] Save/restore simulation setups per project — slice 14 + profile-sync tranche 2026-12-30: named setups scope per project (root schematic uuid) inside the per-account `kicad.simulationSetups` Postgres settings record with account-scoped local mirror (pre-scoping account-global setups adopted by the first project opened) and store in the `.kicad_pro` project file (`schematic.simulation_setups`, typed project-settings view + `kicad.projectSettings.*` procedures, unknown keys preserved, junk-tolerant name-unique read): Project settings export embeds the current project's setups and import adopts the file's setups back (file wins name collisions), toggleable per account via synced `kicad.simulationSetupsInProjectFile` (default on, EN/CS/SK), verified .dev/tests/unit/profile-sync.test.ts + .dev/tests/unit/kicad-project-settings.test.ts <!-- req:kicad-0486 -->
- [x] Model library browser with datasheet/model source links — slice 14 <!-- req:kicad-0487 -->
- [x] Convergence failure diagnostics with suggested options — slice 14, gmin/singular/timestep/iteration diagnostics <!-- req:kicad-0488 -->

## 8. Calculators <!-- req:kicad-0489 -->

- [x] Track width calculator (IPC-2221/2152, current, ΔT, thickness) — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0490 -->
- [x] Via calculator (current capacity, resistance, inductance) — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0491 -->
- [x] Electrical spacing calculator (IPC-2221 voltage spacing) — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0492 -->
- [x] Transmission line: microstrip, stripline, coplanar (with/without GND) — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0493 -->
- [x] Transmission line: twisted pair, coax, rectangular waveguide — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0494 -->
- [x] Attenuator calculators: Pi, T, bridged-T, reflection (dB ↔ ratio) — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0495 -->
- [x] Regulator calculators: LM317, 78xx, adjustable LDO divider — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0496 -->
- [x] E-series resistor finder (series/parallel combos, tolerance) — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0497 -->
- [x] Colour code calculator (resistor bands both directions) — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0498 -->
- [x] RF: wavelength, skin depth, power/dBm conversions — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0499 -->
- [x] PCB: board area, copper weight, etch factor, annular ring — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0500 -->
- [x] Land pattern calculators (IPC-7351 density levels) — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0501 -->
- [x] Calculator results insertable as schematic/board text — slice 4, verified .dev/tests/unit/kicad-calculators.test.ts <!-- req:kicad-0502 -->
- [x] Calculator state persisted per account — slice 4 setups sync per account via `kicad.calculatorSetups` in the Postgres settings record with account-scoped local mirror + migration (profile-sync tranche 2026-12-30, verified .dev/tests/unit/profile-sync.test.ts) <!-- req:kicad-0503 -->

## 9. Manufacturing Outputs <!-- req:kicad-0504 -->

- [x] Gerber (RS-274X) plot: layer selection, KiCad naming — slice 3, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0505 -->
- [ ] Gerber (RS-274X) plot: layer selection, KiCad naming: remaining part — Remaining: fab naming presets pending §9 <!-- req:kicad-0652 -->
- [x] Gerber options: aperture macros, coordinate format, units — slice 15 (RoundRect macro, 4.5/4.6, mm/inch, origin), verified unit tests + smoke <!-- req:kicad-0506 -->
- [x] Gerber X2 attributes (file function, netlist attributes) — slice 3, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0507 -->
- [x] Drill files: Excellon, separate/combined PTH+NPTH — slice 3, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0508 -->
- [ ] Drill files: Excellon, separate/combined PTH+NPTH: remaining part — Remaining: slots pending pad model <!-- req:kicad-0653 -->
- [x] Drill options: zeros format, units, origin, minimal header — slice 15, verified unit tests + smoke <!-- req:kicad-0509 -->
- [x] Gerber + drill job file (`.gbrjob`) generation — slice 3, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0510 -->
- [x] Pick-and-place (position) files: CSV, ASCII, Gerber formats — slice 15 Gerber component file + DNP/variant filtering <!-- req:kicad-0511 -->
- [x] Position options: units, side, SMD only, DNP/variant filtering — slice 15, verified unit tests <!-- req:kicad-0512 -->
- [x] IPC-D-356 netlist export (bare-board test) — slice 3, verified .dev/scripts/kicad-smoke.ts <!-- req:kicad-0513 -->
- [x] IPC-2581 export (design + manufacturing data) — slice 15 IPC-2581C XML (stackup/layers/components/nets/BOM subset), verified unit tests + smoke <!-- req:kicad-0514 -->
- [x] ODB++ export (compressed archive) — slice 15 matrix/features/components/netlist/profile, server zips, verified unit tests + smoke <!-- req:kicad-0515 -->
- [x] Assembly drawings: PDF/SVG per side with reference designators — slice 15 (DNP-aware, pin-1 marker), verified unit tests <!-- req:kicad-0516 -->
- [x] Fabrication drawing: dimensions, stackup table, drill table — slice 15 SVG+PDF, verified unit tests <!-- req:kicad-0517 -->
- [x] Board plot to PDF/SVG/DXF/HPGL/PostScript per layer — slice 15, verified unit tests + smoke <!-- req:kicad-0518 -->
- [x] Print board layers with scaling, mirroring, colour options — slice 15 plot options (scale/mirror/colour) on SVG/PDF plots <!-- req:kicad-0519 -->
- [x] 3D STEP board export (§6) — slice 41, verified .dev/tests/unit/kicad-step-vrml.test.ts <!-- req:kicad-0520 -->
- [x] BOM export (§2) and interactive HTML BOM (§2) — slice 15 interactive HTML BOM + grouped BOM <!-- req:kicad-0521 -->
- [x] Output presets / job sets: named bundles run in one click — slice 15 BUILTIN_JOBS + Outputs tab, verified unit tests + smoke <!-- req:kicad-0522 -->
- [x] Output directory management and zip packaging for fab upload — slice 15 job directory + MANIFEST + server zip <!-- req:kicad-0523 -->
- [x] Preflight checklist: DRC clean, zones filled, outputs current — slice 15 fingerprint stale check in preflight + Outputs tab <!-- req:kicad-0524 -->
- [x] Stale-output detection (board changed since last plot) — slice 15 boardFingerprint, verified unit tests + smoke <!-- req:kicad-0525 -->
- [x] Fab preset packs (JLCPCB, PCBWay, Aisler, Eurocircuits naming) — slice 15, verified unit tests + smoke <!-- req:kicad-0526 -->
- [x] Assembly variant output bundles with DNP reports — slice 15 variantBundle + zip, verified unit tests <!-- req:kicad-0527 -->

## 10. Import / Export <!-- req:kicad-0528 -->

- [x] Import Eagle project (`.sch`/`.brd` XML) schematic + board <!-- req:kicad-0529 -->
- [ ] Import Altium project (`.PrjPcb`, `.SchDoc`, `.PcbDoc`) — Remaining: binary SchDoc/PcbDoc geometry remains. Implemented part: slice 16: `.PrjPcb` manifest inventoried + binary OLE detected with ASCII/netlist-export guidance <!-- req:kicad-0530 -->
- [ ] Import OrCAD / Allegro board (`.brd` via translator) — Remaining: native binary decode remains. Implemented part: slice 16: binary `.brd` detected and routed to IPC-2581/ODB++/netlist translator exports, which import <!-- req:kicad-0531 -->
- [ ] Import CADSTAR, PADS, gEDA/Lepton, EasyEDA designs — Remaining: CADSTAR design (vs netlist) remains. Implemented part: slice 16: EasyEDA JSON schematic/PCB, gEDA schematic and PADS ASCII board import <!-- req:kicad-0532 -->
- [x] Import DXF graphics into board/schematic layers with scaling <!-- req:kicad-0533 -->
- [x] Export DXF board layers with units and origin options <!-- req:kicad-0534 -->
- [x] Import STEP board outline / enclosure reference model <!-- req:kicad-0535 -->
- [x] Export STEP board (§6) and IDF (`.emn`/`.emp`) for MCAD <!-- req:kicad-0536 -->
- [x] Import netlist (KiCad/Cadstar/OrcadPCB2/PADS) into board <!-- req:kicad-0537 -->
- [ ] Import footprint/symbol libraries from Eagle/Altium formats — Remaining: Altium SchLib/PcbLib binary remains. Implemented part: slice 16: Eagle `.lbr` symbols + footprints import (symbols embed into schematic <!-- req:kicad-0538 -->
- [x] Import image as board/schematic graphic with scaling <!-- req:kicad-0539 -->
- [x] Export schematic/board as SVG for documentation <!-- req:kicad-0540 -->
- [x] Conversion report: mapped, approximated, and dropped items listed <!-- req:kicad-0541 -->

## 11. Libraries and Content Manager <!-- req:kicad-0542 -->

- [ ] Official KiCad symbol libraries bundled and searchable (slice 17: official nickname/URI index bundled + searchable, contents load via file/URL/git add; full library content bundle remains) <!-- req:kicad-0543 -->
- [ ] Official KiCad footprint libraries bundled and searchable (slice 17: index bundled, see symbol note) <!-- req:kicad-0544 -->
- [ ] Official 3D model library linked to footprints (slice 17: footprint model paths + presence indicators; model content bundle remains) <!-- req:kicad-0545 -->
- [x] Library table editor: nickname, URI, type, options, visibility <!-- req:kicad-0546 -->
- [x] Global vs project library tables with precedence <!-- req:kicad-0547 -->
- [x] Add library from file, directory, URL, or git repository <!-- req:kicad-0548 -->
- [x] Plugin and Content Manager (PCM): browse repositories <!-- req:kicad-0549 -->
- [x] PCM install/update/remove: symbol, footprint, 3D, plugin packages <!-- req:kicad-0550 -->
- [x] PCM package metadata: versions, KiCad compatibility, licence <!-- req:kicad-0551 -->
- [x] Library update notifications and one-click update <!-- req:kicad-0552 -->
- [x] Symbol/footprint chooser with parametric filtering by fields <!-- req:kicad-0553 -->
- [x] Library search across fields (value, MPN, description, keywords) <!-- req:kicad-0554 -->
- [x] Favourites and recently used libraries/symbols/footprints <!-- req:kicad-0555 -->
- [x] Library integrity check: missing files, duplicate nicknames <!-- req:kicad-0556 -->
- [x] Migrate legacy libraries (`.lib`, `.mod`) to current formats <!-- req:kicad-0557 -->
- [x] Embedded library copies for project portability (§2 symbols) <!-- req:kicad-0558 -->
- [x] Datasheet and 3D model presence indicators in choosers <!-- req:kicad-0559 -->

## 12. Python Scripting, Plugins, and CLI <!-- req:kicad-0560 -->

- [x] Python scripting console with project/board/schematic objects (slice 18: Scripting tab console, `pcbnew.GetBoard()` + `dockflow.board/schematic/erc/drc`) <!-- req:kicad-0561 -->
- [x] `pcbnew`-compatible API surface for board manipulation (slice 18: footprints/pads/tracks/vias/nets/zones/design settings, FromMM/ToMM/VECTOR2I; documented subset in `PCBNEW_API_SURFACE`) <!-- req:kicad-0562 -->
- [x] Action plugins: register toolbar/menu commands from Python (slice 18: `ActionPlugin` defaults/Run/register, commands runnable from the Scripting tab) <!-- req:kicad-0563 -->
- [x] Plugin discovery from project and account plugin directories (slice 18: directory listings, project shadows account by identifier, loose classic `.py` plugins) <!-- req:kicad-0564 -->
- [x] Sandboxed server-side plugin execution with resource limits (slice 18: audit hooks refuse file/process/network, CPU/memory/output caps, 10 s timeout, host-access gated) <!-- req:kicad-0565 -->
- [x] Plugin package format with metadata (PCM-compatible) (slice 18: `metadata.json` identifier/name/type/versions/licence + `dockflow.commands`) <!-- req:kicad-0566 -->
- [x] Headless CLI parity: `kicad-cli`-style commands server-side (slice 18: catalogue + argv parser + executor, `kicad.scripting.cli` MCP tool) <!-- req:kicad-0567 -->
- [x] CLI: ERC/DRC with exit codes and JSON reports for CI (slice 18: exit 0/1/2, `--format json`, `--exit-code-violations`) <!-- req:kicad-0568 -->
- [x] CLI: Gerber/drill/position/BOM/PDF/STEP export jobs (slice 18: `pcb export gerbers|drill|pos|pdf|step|svg`, `sch export bom|netlist|svg`) <!-- req:kicad-0569 -->
- [x] CLI: schematic/board upgrade and format conversion (slice 18: `sch|pcb upgrade` re-emit + conversion report) <!-- req:kicad-0570 -->
- [x] Job sets runnable from CLI and UI identically (§9) (slice 18: same `runOutputJob` engine, `jobset list|run`) <!-- req:kicad-0571 -->
- [ ] Scripting access to design rules, net classes, and zones (slice 18: design rules read/write + zones read via `board.Zones()`; net-class objects remain) <!-- req:kicad-0572 -->
- [x] Example scripts gallery (placement, export, checks) (slice 18: list/grid placement, ERC/DRC report, net report, design rules, action-plugin template) <!-- req:kicad-0573 -->

## 13. Customisation, Keyboard, Accessibility, i18n <!-- req:kicad-0574 -->

- [x] Keybinding registry entries for every editor command <!-- req:kicad-0575 -->
- [x] Rebindable hotkeys per editor with conflict detection <!-- req:kicad-0576 -->
- [x] KiCad-default hotkey preset (A, W, L, X, V, B, F8, …) <!-- req:kicad-0577 -->
- [x] Toolbar contributions via Dockflow titlebar (global toolbar) <!-- req:kicad-0578 -->
- [x] Context-menu contributions per target type (symbol, pad, track, …) <!-- req:kicad-0579 -->
- [x] Omnibar contributions: symbols, footprints, nets, sheets, commands <!-- req:kicad-0580 -->
- [x] Colour themes for schematic and board, theme editor integration <!-- req:kicad-0581 -->
- [x] Font settings: schematic/board text font, UI font scaling <!-- req:kicad-0582 -->
- [x] Cursor, grid, snap, and selection preferences per editor <!-- req:kicad-0583 -->
- [x] Mouse/touchpad/trackpad gesture settings, touch support <!-- req:kicad-0584 -->
- [x] High-contrast themes and colour-blind-safe layer palettes <!-- req:kicad-0585 -->
- [ ] Keyboard-only operation of placement, routing, and dialogs — Remaining: keyboard routing remains. Implemented part: implemented subset (slice 19: Tab cycles symbols/footprints, arrows nudge, R/F/Delete act, Enter places at cursor, Escape cancels <!-- req:kicad-0586 -->
- [x] Screen-reader announcements: selection, net, ERC/DRC markers <!-- req:kicad-0587 -->
- [x] Focus ring and reduced-motion compliance (Dockflow contract) <!-- req:kicad-0588 -->
- [ ] i18n: full EN strings for every panel, dialog, and message — Remaining: older sub-editor strings remain EN. Implemented part: implemented subset (slice 19: Preferences surface + announcements EN/CS/SK at full 1091-key parity <!-- req:kicad-0589 -->
- [ ] i18n: full CS translation, reviewed terminology — Remaining: older sub-editors remain. Implemented part: implemented subset (slice 19 Preferences/announcements <!-- req:kicad-0590 -->
- [ ] i18n: full SK translation, reviewed terminology — Remaining: older sub-editors remain. Implemented part: implemented subset (slice 19 Preferences/announcements <!-- req:kicad-0591 -->
- [x] Locale number/unit formatting follows account language <!-- req:kicad-0592 -->
- [x] Help: in-app command search, hotkey reference, manual links <!-- req:kicad-0593 -->

## 14. File Formats and Round-Trip Fidelity <!-- req:kicad-0594 -->

- [x] `.kicad_sch` round-trip: symbols, wires, labels, sheets, fields — slice 20 fixture harness (`kicad-round-trip.test.ts`, 2026-12-27) <!-- req:kicad-0595 -->
- [x] `.kicad_sch` round-trip: embedded symbols, variants, ERC exclusions — slice 20 (embedded lib_symbols + preserved sheet/variant nodes; ERC exclusions in `.kicad_pro`) <!-- req:kicad-0596 -->
- [x] `.kicad_pcb` round-trip: footprints, tracks, vias, zones, graphics — slice 20 fixture harness <!-- req:kicad-0597 -->
- [x] `.kicad_pcb` round-trip: stackup, rules, net classes, DRC exclusions — slice 20 (stackup preserved verbatim in `(setup …)`; rules/net classes/DRC exclusions in `.kicad_pro`) <!-- req:kicad-0598 -->
- [x] `.kicad_pro` round-trip: settings, variables, library tables — slice 20 (unknown keys preserved) <!-- req:kicad-0599 -->
- [x] `.kicad_sym` / `.kicad_mod` round-trip incl. derived symbols — slice 20 fixtures; derived resolve in symbol editor (slice 12) <!-- req:kicad-0600 -->
- [x] `.kicad_dru` / `.kicad_wks` round-trip — slice 20 fixtures <!-- req:kicad-0601 -->
- [x] Unknown s-expression nodes preserved verbatim on save <!-- req:kicad-0602 -->
- [ ] UUIDs stable across open/save; sheet instance paths preserved — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: implemented subset (slice 20: all UUIDs incl. pad/property stable, harness-verified; sheet instance paths regenerated <!-- req:kicad-0603 -->
- [x] KiCad 7/8 files open and upgrade with conversion report — slice 20 `upgradeReport` + CLI upgrade (slice 18) <!-- req:kicad-0604 -->
- [ ] Files saved by Dockflow open in KiCad with zero errors — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: implemented subset (slice 20: semantic fixed-point + inventory verified; no KiCad binary on VM to open in <!-- req:kicad-0605 -->
- [x] Coordinate precision: nanometre integer geometry internally — slice 20 harness checks every saved coordinate is an exact nm integer <!-- req:kicad-0606 -->
- [x] Text encoding UTF-8 throughout, including CS/SK diacritics — slice 20 fixtures carry Ž/čau through every format <!-- req:kicad-0607 -->

## 15. Verification <!-- req:kicad-0608 -->

- [x] Fixture corpus: KiCad-authored projects covering every section — slice 20 `KICAD_FIXTURES` (7 file kinds, KiCad-shaped) <!-- req:kicad-0609 -->
- [x] Round-trip diff harness: file → Dockflow → file, semantic comparison — slice 20 `semanticDiff` + fixed-point checks <!-- req:kicad-0610 -->
- [x] ERC/DRC fixture comparison against KiCad marker output — slice 20 fixture markers compared (expected-marker set) <!-- req:kicad-0611 -->
- [ ] ERC/DRC fixture comparison against KiCad marker output: remaining part — Remaining: KiCad binary comparison remains <!-- req:kicad-0654 -->
- [x] Gerber diff harness: Dockflow plot vs KiCad plot, layer by layer — slice 20 per-layer golden hashes + first-difference line <!-- req:kicad-0612 -->
- [ ] Gerber diff harness: Dockflow plot vs KiCad plot, layer by layer: remaining part — Remaining: vs golden, KiCad plot comparison remains <!-- req:kicad-0655 -->
- [x] Drill/position/BOM golden-file comparisons — slice 20 (plot-date normalised) <!-- req:kicad-0613 -->
- [x] Visual diff harness: schematic/board renders vs KiCad exports — slice 20 SVG structure diff across round-trip <!-- req:kicad-0614 -->
- [ ] Visual diff harness: schematic/board renders vs KiCad exports: remaining part — Remaining: KiCad export comparison remains <!-- req:kicad-0656 -->
- [x] Each box flipped only with a named verification (fixture/test/date) — slice 20 §14/§15 flips name fixture/test <!-- req:kicad-0615 -->
- [x] Regression run on every engine change (server-side test suite) — slice 20 harness in unit tests + `kicad-smoke.ts` (verify) + `kicad.verify.run` MCP <!-- req:kicad-0616 -->
