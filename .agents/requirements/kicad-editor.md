# Plan + contract: KiCad-parity PCB designer panel <!-- req:kicad-editor-0001 -->

Preserved contract detail (former plan: kicad-editor.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:kicad-editor-0002 -->

Status: slice 1 (schematic) + slice 2 (PCB layout editor: board model, <!-- req:kicad-editor-0003 -->
`.kicad_pcb` round-trip, forward annotation, placement, 45° routing/vias,
zones, outline, ratsnest, DRC) + slice 3 (manufacturing outputs:
Gerber RS-274X/X2, Excellon drill, pick-and-place, grouped BOM,
IPC-D-356, `.gbrjob`, preflight; `plugins/pcb/functions/manufacturing.ts`,
`kicad.output.*` server procedures auto-projected as MCP tools, panel
File-menu downloads) + slice 4 (calculators §8: track/via/spacing,
transmission lines, attenuators, regulators, E-series, colour code, RF,
board properties, IPC-7351 land patterns; `plugins/pcb/functions/calculators.ts`,
`kicad.calculator.*` MCP tools, Calculators sub-editor tab with
insert-as-text and per-account localStorage state) + slice 5 (annotation
scope/order/keep-reset/fill-gaps, expanded ERC with pin-conflict matrix,
severity config, exclusions and text/JSON report, netlist export
KiCad/Cadstar/OrCAD/PADS/SPICE; `plugins/pcb/functions/schematic-checks.ts`,
`kicad.schematic.annotate/erc/netlistExport` MCP tools, panel File-menu
actions) + slice 6 (project files: `.kicad_pro`/`.kicad_prl` JSON with
unknown-key preservation, text/path variables, project tree, archive
manifest; `plugins/pcb/functions/project.ts`, `kicad.project.*` MCP tools) +
slice 7 (templates + archive: 8 built-in templates across Arduino
shield / Raspberry Pi HAT / Eurocard / fab-preset categories with
outline+stackup+rules, variable substitution on instantiation,
save-as-template `meta/info.html`+`icon.svg`+`template.json` bundle,
zip archive/unarchive with path-traversal + size caps, recent-projects
pin/remove/clear/missing engine; `plugins/pcb/functions/project-templates.ts`,
`project-archive.ts`, panel File-menu New-from-template + Archive
project) + slice 8 (library/rule/worksheet formats: `.kicad_sym` read/write,
`.pretty/` of `.kicad_mod` with pads/graphics/models/preserved unknown nodes,
`.kicad_dru` custom rules parse/serialize/validate, `.kicad_wks` drawing
sheet + default title-block sheet, paper sizes + title_block engine;
`plugins/pcb/functions/library-files.ts`, `kicad.files.*` MCP tools) + slice 9
(board setup: copper layers 1-32 + technical-layer toggles in the setup
model, physical stackup with 2L/4L/6L impedance fab presets and
`(setup (stackup ...))` s-expression round-trip, net classes with
pattern + membership assignment and effective-clearance resolution,
global constraints, predefined sizes, mm/mil/inch per-field parsing,
expanded DRC in `plugins/pcb/functions/board-drc.ts` — net-class clearance,
via/hole/annular/hole-to-hole/copper-to-edge/silk/text/diff-pair
checks, severity config + exclusions, text/JSON/HTML report —
connectivity percentage and board statistics;
`plugins/pcb/functions/board-setup.ts`, `kicad.setup.*` MCP tools, Board setup
sidebar section in the PCB editor) + slice 10 (placement operations:
courtyard-edge align, equal-centre distribute, grid/circle arrange,
linear/grid/circular arrays with sequential reference numbering,
duplicate-with-next-reference, exact X/Y/any-angle/side position edits,
footprint lock enforced across drag/rotate/flip/delete/group ops;
`plugins/pcb/functions/placement.ts`, `kicad.placement.*` MCP tools, Placement
sidebar section with Shift-click multi-select) + slice 11 (3D viewer:
scene engine `plugins/pcb/functions/view3d.ts` — substrate from Edge.Cuts,
copper/silk surface boxes, component bodies with library-id height
estimates + per-reference model offset/rotation/scale/height overrides
and missing-model placeholders, bottom-side parts below the board,
mask/finish colours, exploded view, AABB collision/clearance,
measurement, preset views, glTF 2.0 + VRML export; `kicad.view3d.*`
MCP tools; 3D sub-editor tab with orbit/zoom canvas, toggles, click
cross-probe, PNG export) + slice 12 (symbol editor §3: editable model
with pin graphic styles/alternates/units/De Morgan body styles, filled
graphics, fields with visibility/position, derived symbols with resolve,
DIP/QFP/BGA wizards, pin-table TSV bulk edit, datasheet pin-list import,
pin + KLC-style checker, library tree/search, fields table, copy/export/
import `.kicad_sym`; `plugins/pcb/functions/symbol-editor.ts`, `kicad.symbol.*`
MCP tools, Symbol sub-editor tab with SVG preview) + slice 13
(footprint editor §4: editable model over `.kicad_mod` with pad
margins/clearance/zone-connection/custom primitives and 3D model
offset/scale/rotate round-trip (`plugins/pcb/functions/footprint-file.ts` split
out of library-files), chip/SOIC/QFP/QFN/BGA/DIP/header wizards with
QFN exposed pad + thermal via array and BGA ball-map depopulation, pad
arrays with row/column/serpentine/alphanumeric numbering, courtyard +
silkscreen pin-1/polarity generators, checker (courtyard/silk-over-pad/
numbering/drill/annular/overlap), IPC-7351 naming, pin/pad mapping,
pad-table TSV, import-from-board, copy/export/import `.pretty`;
`plugins/pcb/functions/footprint-editor.ts` + footprint-checks/library-tree/
pad-table/bounds, `kicad.footprint.*` MCP tools (148 kicad tools),
Footprint sub-editor tab with SVG preview) + slice 14 (simulation §7:
ngspice 42 server binary in `~/workspace/tools/ngspice` — approved
stack, ensure-stack reinstalls from the Ubuntu .deb — host-gated
argv-only runner with fixed control block and validated user SPICE
text (no `.control`/shell), netlist generation from the connectivity
compiler with pin-name ordering and auto-driven power nets, built-in
diode/BJT/MOSFET/op-amp/switch models + user `.model`/`.subckt`
library text, OP/DC/AC/tran/noise/TF/PZ/disto analyses, parameter
sweep + seeded Monte Carlo, tuner sliders, waveform viewer with
cursors/measurements/FFT/magnitude-phase, convergence diagnostics and
option presets, CSV/netlist export, named setups; `plugins/pcb/functions/spice.ts`,
`kicad.spice.*` MCP tools (155 kicad tools), Simulation sub-editor tab) + slice 15 (manufacturing outputs §9
completion: Gerber aperture-macro/coordinate-format/unit/origin options,
Excellon zero/unit/origin/minimal-header options, pick-and-place Gerber
+ DNP/variant filtering, fab preset packs JLCPCB/PCBWay/Aisler/ <!-- req:kicad-editor-0004 -->
Eurocircuits/KiCad naming, IPC-2581C XML, ODB++ archive structure, <!-- req:kicad-editor-0005 -->
per-layer SVG/DXF/HPGL/PostScript/PDF plots with scale/mirror/colour,
assembly + fabrication drawings SVG/PDF, interactive HTML BOM, named
job sets with directory + manifest + server zip packaging, board
fingerprint stale-output detection in preflight, variant bundles with
DNP reports; `plugins/pcb/functions/manufacturing-outputs.ts` +
`manufacturing-plots.ts`, output router extracted to
`packages/server/src/kicad-output.ts`, `kicad.output.*` MCP tools (164 kicad
tools), Outputs sub-editor tab with preflight/preset/job/variant
controls + assembly preview) + slice 16 (import/export §10: Eagle
`.sch`/`.brd`/`.lbr` XML schematic/board/library, EasyEDA JSON,
gEDA/Lepton schematic, PADS ASCII board, Altium `.PrjPcb` manifest +
binary OLE/Allegro detection with translator guidance, netlist import
KiCad/Cadstar/OrCAD PCB II/PADS applied to board pad nets, DXF import
with $INSUNITS scaling + layer mapping and DXF export with
units/origin, STEP AP214 faceted-B-rep board export + STEP
outline/enclosure profile import, IDF 3.0 `.emn`/`.emp` export +
`.emn` import, schematic/board SVG documentation export, raster
image import scaled to mm; every importer returns a mapped/
approximated/dropped conversion report; `plugins/pcb/functions/eagle-import.ts`
+ `import-export.ts` + `interchange.ts`, `kicad.transfer.*` MCP tools <!-- req:kicad-editor-0006 -->
(181 kicad tools), Transfer sub-editor tab) + slice 17 (libraries + <!-- req:kicad-editor-0007 -->
content manager §11: `sym-lib-table`/`fp-lib-table` parse/serialize
with nickname/URI/type/options/description/visibility, global vs
project precedence with shadow reporting, add from
file/directory/URL/git, integrity check (duplicates, missing,
kind mismatch), official KiCad library index bundled as data,
unified symbol/footprint catalogue search across fields with
parametric filters (engineering ranges), favourites/recent usage,
datasheet/3D presence indicators, embedded library copies, PCM
repository metadata parse + SSRF-guarded fetch, install/update/
remove planning with KiCad-version compatibility, update checks,
legacy `.lib`/`.mod` migration; `plugins/pcb/functions/library-manager.ts`
+ `library-legacy.ts`, `kicad.libraries.*` MCP tools (201 kicad <!-- req:kicad-editor-0008 -->
tools), Libraries sub-editor tab) + slice 18 (Python scripting, <!-- req:kicad-editor-0009 -->
plugins + headless CLI §12: sandboxed server Python subprocess —
audit hooks refuse file/process/network access, resource limits,
host-access gated — with a `pcbnew` shim over the open board
(footprints/pads/tracks/vias/nets/zones/design settings,
ActionPlugin registration) and `dockflow` board/schematic/erc/drc
objects; mutations collected in Python, validated and applied in
TypeScript; PCM-compatible plugin metadata + project/account
discovery with shadowing; `kicad-cli`-style executor with ERC/DRC
exit codes + JSON, export jobs, upgrade, job sets via the §9
engine; `plugins/pcb/functions/scripting.ts` +
`packages/server/src/kicad-script-runner.ts`, `kicad.scripting.*` MCP tools
(209 kicad tools), Scripting sub-editor tab) + slice 19
(customisation/keyboard/accessibility/i18n §13: 60-command catalogue
registered in the global keybinding registry with a general
`when`-gate so one binding means different things per sub-editor,
Dockflow + KiCad-default presets (A/W/L/X/V/B/F8), per-editor
conflict detection, rebindable in Settings; schematic/board colour
themes incl. high-contrast + Okabe–Ito colour-blind-safe with WCAG
contrast reports; per-editor grid/snap/cursor/selection/font
preferences, wheel/pinch/two-finger/touch gestures, reduced-motion
+ announcement toggles persisted per account; context-menu targets <!-- req:kicad-editor-0010 -->
(symbol/wire/label/footprint/pad/track/via/zone/net/sheet/canvas), <!-- req:kicad-editor-0011 -->
omnibar over symbols/footprints/nets/sheets/commands, locale
mm/mil/inch formatting, EN/CS/SK Preferences surface + screen-reader
announcements, keyboard Tab-cycle/nudge/place; `plugins/pcb/functions/customisation.ts`,
`kicad.customisation.*` MCP tools (222 kicad tools), Preferences
sub-editor tab) + slice 20 (file formats + verification §14/§15:
`plugins/pcb/functions/round-trip.ts` — format/version detection, KiCad 7/8
upgrade reports, semantic s-expression diff, round-trip fidelity
report per file kind, 7-fixture corpus, ERC/DRC fixture comparison,
golden manufacturing outputs, SVG visual diff; pad/property UUIDs
and board setup children (stackup) now survive save, worksheet
tbtext name fixed; `kicad.verify.*` MCP tools (229 kicad tools),
Verification sub-editor tab) + slice 21 (project lifecycle §1:
`plugins/pcb/functions/project-lifecycle.ts` — new-project wizard validation,
save-all/save-as (rename + library-table relink to `${KIPRJMOD}`)/
save-a-copy planning, autosave policy per document kind + rotating
backups + crash-recovery offers, external-change detection
(clean reload vs dirty prompt), read-only outside workspace, legacy
`.pro/.sch/.brd/.lib/.dcm/.mod` detection with native library
conversion + migration report, path-variable global/project scopes,
embedded-file inventory, project notes, version snapshots + restore
plan, lock-file presence, semantic revision diff, annotation/ERC/DRC
change log; `kicad.project.lifecycle.*` MCP tools (248 kicad tools),
Project sub-editor tab) + slice 22 (schematic fields/BOM/variants §2:
placed-symbol model carries datasheet, ordered custom fields with
visibility, unit and dnp/in_bom/on_board/exclude_from_sim flags through
`.kicad_sch` round-trip; `plugins/pcb/functions/schematic-fields.ts` — fields
table, bulk + regex field editing, grouping, named assembly variants
with per-reference DNP/value/footprint/field overrides, preset BOMs
(KiCad/JLCPCB/PCBWay/assembly/procurement) with DNP omit/mark and
procurement-identity grouping, supplier/datasheet search links;
legacy grouped BOM honours DNP/in_bom/datasheet;
`kicad.schematic.fields.*` MCP tools (256 kicad tools), Fields
sub-editor tab) + slice 23 (routing + track editing §5:
`plugins/pcb/functions/routing.ts` — 45°/90°/free corner modes, collision
highlight, walk-around clearance-halo detours, push-and-shove of
tracks with heal corner smoothing, through/blind/buried/microvia
span rules against the copper stack + type cycling, width choices
(net class/predefined/custom), layer switching with automatic via,
differential-pair routing from net-class width/gap with via pair,
polarity swap and skew (mm+ps) readout, live net length/delay,
serpentine/sawtooth length tuning to target, track chain selection
+ width/layer edit, segment/corner/via dragging with connectivity, <!-- req:kicad-editor-0012 -->
break/merge-collinear/heal, unroute selected/net/net-class/global, <!-- req:kicad-editor-0013 -->
board cleanup counts + apply, BGA/QFN fanout dog-bones, arc tracks,
teardrop polygons, via stitching/shielding, net colour/isolated
view state; `kicad.routing.*` MCP tools (287 kicad tools), Routing
sidebar section driving the canvas route/via tools) + slice 24
(zones, keepouts and copper §5: full zone model round-trip — name,
multi-layer, hatch, pad connection, min thickness, fill mode,
thermal gap/spoke width/count/angle, corner smoothing, island
removal, keepout rule areas, filled polygons; `plugins/pcb/functions/zones.ts`
Clipper2 server fill with clearance halos, thermal spokes,
higher-priority/keepout subtraction, min-thickness opening and
connected-component island removal, hatched fill lines, keepout
violations, zone DRC, copper polygon shapes + net ties;
`kicad.zones.*` MCP tools (302 kicad tools), Zones sidebar section,
filled rendering + Gerber/plots from filled polygons) + slice 25
(board graphics and outline §5: arc/textbox/dimension/barcode/image/
table graphic kinds with file round-trip, outline analysis and
DXF/footprint/graphic sources, dimension value/geometry for aligned/
orthogonal/leader/radial/angular, QR/Code 39/EAN-13 barcodes,
stackup/drill tables, board/drill origins; `plugins/pcb/functions/board-graphics.ts`,
`kicad.graphics.*` MCP tools (313 kicad tools), Graphics sidebar
section) + slice 26
(schematic editor depth §2: item bounds, box selection contain/
intersect with kind filter, find/replace, block operations,
align/distribute, inspector, net highlight, zoom presets, named
history; `plugins/pcb/functions/schematic-editor.ts`,
`kicad.schematicEditor.*` MCP tools (322 kicad tools), Schematic
edit sidebar section; contract `.agents/requirements/kicad-schematic-editor.md`)
implemented
2026-12-27; tracked in
`.agents/requirements/kicad.md`. Positive statements only;
this file is the contract the code is built against. Every dependency
choice in §7 waits for the maintainer's decision before installation.

## Goal <!-- req:kicad-editor-0014 -->

Dockflow contains a complete PCB designer at KiCad parity: project manager, <!-- req:kicad-editor-0015 -->
schematic editor, symbol editor, footprint editor, PCB editor, 3D viewer,
SPICE simulation, calculators, manufacturing outputs, library/content
manager, and Python scripting — one panel, five sub-editors, KiCad project
files as the native on-disk format. A project authored in Dockflow opens in
KiCad with zero errors, and a KiCad project opens in Dockflow with full
round-trip fidelity (§8).

## Current state (2026-12-27) <!-- req:kicad-editor-0016 -->

- Panel: planned. The shell, toolbar/context/keybinding/omnibar <!-- req:kicad-editor-0017 -->
  contribution systems, i18n (EN/CS/SK), Postgres + localStorage persistence,
  and the server-processing rule (ADR-0017) are the foundations it builds on.
- Reference target: KiCad 9.x formats and behaviour. Fixtures record the <!-- req:kicad-editor-0018 -->
  exact KiCad version that produced them, so parity claims stay testable as
  KiCad evolves.

## 1. Panel contract <!-- req:kicad-editor-0019 -->

One Dockflow panel (`kicad`), content-focused, tools in the titlebar via the <!-- req:kicad-editor-0020 -->
global toolbar. Inside the panel, five sub-editors present as tabs — the
tab strip is content navigation between documents, consistent with the
Document panel's mode handling:

<!-- req:kicad-editor-0021 -->

| Sub-editor tab | Document | Canvas |
| --- | --- | --- |
| Schematic | `.kicad_sch` sheet set | Canvas2D vector | <!-- req:kicad-editor-0125 -->
| PCB | `.kicad_pcb` board | WebGL (Canvas2D fallback) | <!-- req:kicad-editor-0126 -->
| Symbol | `.kicad_sym` library entry | Canvas2D vector | <!-- req:kicad-editor-0127 -->
| Footprint | `.kicad_mod` library entry | WebGL/Canvas2D shared with PCB | <!-- req:kicad-editor-0128 -->
| 3D | board + models | WebGL 3D (§7.4) | <!-- req:kicad-editor-0129 -->

- Project home is the panel's empty state: recent projects, templates, <!-- req:kicad-editor-0022 -->
  project tree (sheets, board, libraries, outputs). Opening a
  `.kicad_pro`/`.kicad_sch`/`.kicad_pcb` file from Files, omnibar, or the
  file tree routes into this panel at the matching sub-editor.
- Each sub-editor registers: toolbar actions through <!-- req:kicad-editor-0023 -->
  `useToolbarFocus` (focused selection first, then panel actions),
  context-menu contributions per target type (`kicad-symbol`,
  `kicad-footprint`, `kicad-pad`, `kicad-track`, `kicad-net`,
  `kicad-sheet`, …), keybindings in the registry under a `kicad.*`
  namespace with a KiCad-default preset, and omnibar contributions
  (symbols, footprints, nets, sheets, commands).
- Sidebars inside the panel follow the main sidebar's styling: sheet <!-- req:kicad-editor-0024 -->
  navigator (Schematic), layers/appearance + selection inspector (PCB),
  library tree (Symbol/Footprint). Inspectors are content and stay in-panel.
- Save flows through File menu / Cmd+S and saves every dirty document in <!-- req:kicad-editor-0025 -->
  the project. Autosave, backups, and crash recovery follow the parity
  list §1. Everything persists localStorage + Postgres per account
  ("data everywhere"); project files on disk stay the interchange format.
- Panel chunk is `lazy()` + idle-prefetched; geometry, 3D, and simulation <!-- req:kicad-editor-0026 -->
  code loads inside the panel chunk only, per the performance rules.
  Budgets: sub-editor switch < 50 ms to paint from warm state, canvas
  pan/zoom at display refresh on a 10k-item board, initial shell JS
  unchanged (panel code fully split).

## 2. Document models <!-- req:kicad-editor-0027 -->

Authoritative models live on the server. The client receives a renderable <!-- req:kicad-editor-0028 -->
view model (flattened geometry + style + hit-test index) and sends edit
operations; the server applies, validates, and returns diffs.

### 2.1 Schematic graph <!-- req:kicad-editor-0029 -->

<!-- req:kicad-editor-0030 -->

```ts
type SchematicDocument = {
  sheets: Sheet[];               // hierarchy via sheet instances
  embeddedSymbols: SymbolDef[];  // self-contained library copies
  variants: Variant[];
  ercExclusions: Exclusion[];
};
type Sheet = {
  uuid: string; file: string; name: string; page: string;
  symbols: SymbolInstance[];     // reference, value, fields, units, flags
  wires: Wire[]; buses: Bus[]; junctions: Point[];
  labels: Label[];               // local | global | hierarchical
  sheetInstances: SheetInstance[]; // child sheet + sheet pins
  graphics: Graphic[]; texts: TextItem[]; images: ImageItem[];
  noConnects: Point[];
};
```

Connectivity is a derived graph, recomputed server-side incrementally: <!-- req:kicad-editor-0031 -->
pins, wire endpoints, junctions, and labels form nodes; label scope rules
(local/global/hierarchical/power) merge nodes into nets. The netlist is a
pure function of the schematic graph plus annotation state, which makes
ERC, BOM, simulation netlists, and forward annotation share one compiler.

### 2.2 PCB geometry <!-- req:kicad-editor-0032 -->

<!-- req:kicad-editor-0033 -->

```ts
type BoardDocument = {
  stackup: Stackup;              // layers, materials, thicknesses
  netClasses: NetClass[]; designRules: CustomRule[];
  footprints: FootprintInstance[]; // pads, graphics, fields, model refs
  tracks: TrackSegment[]; vias: Via[]; arcs: TrackArc[];
  zones: Zone[];                 // polygon + fill settings + filled geometry
  graphics: BoardGraphic[]; dimensions: Dimension[];
  outline: OutlineShape[];       // Edge.Cuts geometry
  drcExclusions: Exclusion[];
};
```

All coordinates are integer nanometres internally (KiCad's own resolution), <!-- req:kicad-editor-0034 -->
so geometry predicates stay exact and round-trips stay lossless. Nets are
identified by name + class; connectivity (ratsnest, unrouted list) is a
derived graph over pads, tracks, vias, and zone fills per layer.

### 2.3 Libraries <!-- req:kicad-editor-0035 -->

Symbol and footprint libraries are documents too: a `.kicad_sym` file is a <!-- req:kicad-editor-0036 -->
list of symbol definitions (graphics, pins, units, fields, derived-symbol
links); a `.pretty` directory is a list of footprint definitions (pads,
graphics, 3D model references). Library tables (global + project) map
nicknames to locations; choosers query a server-side index over fields so
parametric search stays instant across the full official libraries.

### 2.4 Netlist sync: forward and back annotation <!-- req:kicad-editor-0037 -->

- Identity is the sheet-instance UUID path (`/sheet-uuid/symbol-uuid`), <!-- req:kicad-editor-0038 -->
  stable across reference renames — matching KiCad's timestamp matching.
- Forward (schematic → PCB, F8): the server diffs the compiled netlist <!-- req:kicad-editor-0039 -->
  against the board (new/changed/removed footprints, pad-net changes,
  field changes) and returns a change report; the client previews it, the
  user confirms, the server applies it as one undoable transaction.
- Back (PCB → schematic): reference, value, and footprint changes made on <!-- req:kicad-editor-0040 -->
  the board produce the symmetric diff against the schematic.
- Cross-probing rides the same identity: selection in either sub-editor <!-- req:kicad-editor-0041 -->
  resolves to the counterpart item and highlights it.

## 3. Rendering <!-- req:kicad-editor-0042 -->

- **Schematic / Symbol:** Canvas2D with a retained scene list, spatial <!-- req:kicad-editor-0043 -->
  index for hit-testing, and dirty-region redraw. Vector text uses the
  KiCad stroke font (server-supplied metrics) so sheet rendering matches
  KiCad plots glyph-for-glyph.
- **PCB / Footprint:** WebGL instanced rendering — tracks, vias, pads, and <!-- req:kicad-editor-0044 -->
  zone fills batch by layer; layer visibility/opacity/high-contrast are
  shader uniforms, so appearance changes cost one uniform update.
  Canvas2D fallback renders the identical view model for environments
  where WebGL is unavailable. Zone fill polygons arrive pre-triangulated
  from the server.
- **3D:** WebGL scene graph (§7.4); board substrate/copper/silk generated <!-- req:kicad-editor-0045 -->
  server-side as meshes, component models tessellated server-side and
  streamed as binary geometry with level-of-detail.
- Hit-testing, snapping candidates, and selection geometry compute on the <!-- req:kicad-editor-0046 -->
  client from the view model (input capture), while every mutation
  validates and commits on the server.

## 4. Server-processing split <!-- req:kicad-editor-0047 -->

Server owns: s-expression parsing/serialising, schematic connectivity and <!-- req:kicad-editor-0048 -->
netlist compilation, ERC, annotation, DRC, zone filling, ratsnest,
clearance geometry, Gerber/drill/position/IPC/ODB++ generation, SPICE
runs, STEP tessellation, library indexing, import translators
(Eagle/Altium/OrCAD/DXF), BOM generation, and Python plugin execution
(sandboxed, resource-limited).

Client owns: rendering, input capture, selection/tool state, optimistic <!-- req:kicad-editor-0049 -->
echo, and view state (zoom, layer visibility, active sheet).

### Interactive routing latency tiers <!-- req:kicad-editor-0050 -->

Routing is the one interaction where round-trip latency is felt directly, <!-- req:kicad-editor-0051 -->
so it is tiered:

1. **Preview tier (client, per pointer move):** the in-progress segment, <!-- req:kicad-editor-0052 -->
   45° corner, and clearance halo render locally from the view model.
   Pure presentation; the server state is untouched.
2. **Assist tier (server, debounced ~30–60 ms / on segment commit):** <!-- req:kicad-editor-0053 -->
   push-and-shove and walk-around resolution, live DRC markers, length
   and skew readouts. The client sends the proposed path; the server
   returns the resolved geometry diff; the client reconciles its echo.
3. **Commit tier (server, on click/via/finish):** the routed chain lands <!-- req:kicad-editor-0054 -->
   as one undoable transaction with full DRC validation.

On the local VM→Mac tunnel this keeps the pointer path at display refresh <!-- req:kicad-editor-0055 -->
while every geometric decision stays server-authoritative. The same three
tiers cover dragging footprints with connected tracks and length tuning.

## 5. API contract sketch (tRPC, server-side) <!-- req:kicad-editor-0056 -->

<!-- req:kicad-editor-0057 -->

| Procedure | Shape |
| --- | --- |
| `kicad.openProject` | path → project summary, sheet tree, board summary | <!-- req:kicad-editor-0130 -->
| `kicad.schematic.view` | sheet uuid → view model + connectivity digest | <!-- req:kicad-editor-0131 -->
| `kicad.schematic.applyEdits` | edit ops[] → diff + ERC markers | <!-- req:kicad-editor-0132 -->
| `kicad.schematic.erc` | scope → markers, exclusions honoured | <!-- req:kicad-editor-0133 -->
| `kicad.schematic.annotate` | options → annotation diff | <!-- req:kicad-editor-0134 -->
| `kicad.board.view` | viewport/layers → geometry chunks + ratsnest | <!-- req:kicad-editor-0135 -->
| `kicad.board.applyEdits` | edit ops[] → diff + DRC markers | <!-- req:kicad-editor-0136 -->
| `kicad.board.routeAssist` | proposed path + mode → resolved geometry | <!-- req:kicad-editor-0137 -->
| `kicad.board.drc` | scope → markers, connectivity summary | <!-- req:kicad-editor-0138 -->
| `kicad.sync.forward` / `.back` | options → change report; `.apply` commits | <!-- req:kicad-editor-0139 -->
| `kicad.library.search` | query + filters → symbols/footprints page | <!-- req:kicad-editor-0140 -->
| `kicad.simulate.run` | analysis setup → waveform traces | <!-- req:kicad-editor-0141 -->
| `kicad.export.run` | job set → output files + preflight report | <!-- req:kicad-editor-0142 -->
| `kicad.import.run` | source format + file → project + conversion report | <!-- req:kicad-editor-0143 -->

Inputs are zod-validated; edit ops are a discriminated union per document <!-- req:kicad-editor-0058 -->
type; every mutation returns the authoritative diff plus fresh check
markers, so the client state is always a reconciliation of server truth.

## 6. Persistence <!-- req:kicad-editor-0059 -->

- Project files on disk (workspace) are the interchange format; the server <!-- req:kicad-editor-0060 -->
  reads/writes them in place.
- Per-account Postgres + localStorage hold: recent projects, panel/view <!-- req:kicad-editor-0061 -->
  state, library tables (global), calculator state, hotkey/theme choices,
  simulation setups, output job sets, and queued offline edits.
- Undo history is server-side per document session, named steps, shared <!-- req:kicad-editor-0062 -->
  correctly under co-authoring (own-changes undo).


## 7. Dependency options — decisions for the maintainer <!-- req:kicad-editor-0063 -->

Each row: options, trade-offs, recommendation. Installation waits for <!-- req:kicad-editor-0064 -->
the maintainer's pick, per the dependency rule. Licence notes matter here because
KiCad itself is GPL-3.0: linking KiCad code into Dockflow carries copyleft
obligations for the combined work, while reimplementing formats and
behaviour (file formats are facts, and the s-expression grammar is
documented) keeps Dockflow's licence surface clean. Every recommendation
below follows the reimplementation path.

### 7.1 Geometry kernel (zone fill, clearance, polygon boolean) <!-- req:kicad-editor-0065 -->

<!-- req:kicad-editor-0066 -->

| Option | Gains | Costs |
| --- | --- | --- |
| **Clipper2 (WASM, server)** — recommended | Battle-tested integer polygon clipping/offsetting, exactly the operations zone fill and clearance halos need; nanometre-integer model maps 1:1; small, permissively licensed (BSL) | WASM build step on the server; API is C++-shaped, needs a thin typed wrapper (one function per file) | <!-- req:kicad-editor-0144 -->
| Custom TypeScript geometry | Full control, debuggable, matches codebase style | Polygon boolean + offsetting is the hardest code in the whole panel; months of edge cases (self-intersection, holes, arcs) before DRC is trustworthy | <!-- req:kicad-editor-0145 -->
| `polygon-clipping` / `martinez` (JS) | Pure JS, quick start | Float coordinates fight the integer-nanometre model; performance and robustness trail Clipper2 on dense zone fills | <!-- req:kicad-editor-0146 -->

### 7.2 Interactive router + autorouter strategy <!-- req:kicad-editor-0067 -->

<!-- req:kicad-editor-0068 -->

| Option | Gains | Costs |
| --- | --- | --- |
| **Custom push-and-shove on the server** — recommended for interactive routing | Matches KiCad behaviour (shove/walk-around/highlight), fits the latency tiers in §4, builds on the §7.1 kernel | The single largest engine piece after DRC; sequenced as its own slice (§9) | <!-- req:kicad-editor-0147 -->
| Freerouting (Java, server subprocess) for autorouting | Mature Specctra autorouter, DSN/SES interchange is standard | JVM on the VM, GPL-3.0 (subprocess boundary keeps it arm's-length; still a licence conversation), autoroute quality varies by board | <!-- req:kicad-editor-0148 -->
| Custom autorouter | One engine, one language | Research-grade problem; parity bar is KiCad + Freerouting-class results | <!-- req:kicad-editor-0149 -->
| Interactive-only first, autorouter as a later slice | Ships a usable designer sooner; autorouter slots behind the same API | Autorouting boxes in the parity list wait for that slice | <!-- req:kicad-editor-0150 -->

Recommendation: custom interactive router; autorouter decision deferred to <!-- req:kicad-editor-0069 -->
its slice, with Freerouting-behind-DSN as the leading candidate.

### 7.3 SPICE engine <!-- req:kicad-editor-0070 -->

<!-- req:kicad-editor-0071 -->

| Option | Gains | Costs |
| --- | --- | --- |
| **ngspice server binary** — recommended | The reference engine KiCad itself embeds; full analyses (OP/DC/AC/transient/noise/Monte Carlo); models behave identically | Native binary in `~/workspace/tools/` (same pattern as typst/pandoc); process management + output parsing | <!-- req:kicad-editor-0151 -->
| ngspice WASM in browser | Zero server load | Conflicts with the server-processing rule; large download in the panel chunk; model library handling duplicates server state | <!-- req:kicad-editor-0152 -->
| Custom MNA solver in TypeScript | Educational, small | Convergence and device-model coverage trail ngspice by decades; parity unreachable | <!-- req:kicad-editor-0153 -->

### 7.4 3D viewer + STEP handling <!-- req:kicad-editor-0072 -->

<!-- req:kicad-editor-0073 -->

| Option | Gains | Costs |
| --- | --- | --- |
| **three.js client + OCCT server tessellation** — recommended | three.js is the standard WebGL scene library (orbit, materials, raycast picking); OpenCascade reads STEP properly and tessellates to glTF/binary meshes the client streams | OCCT is a large native dependency on the server; three.js adds panel-chunk weight (lazy-loaded with the 3D tab) | <!-- req:kicad-editor-0154 -->
| three.js + client-side STEP parser (occt-import-js WASM) | One less server binary | Multi-MB WASM in the browser, tessellation CPU on the client — against the server rule; large assemblies strain tab memory | <!-- req:kicad-editor-0155 -->
| Custom WebGL renderer | Smallest bundle, full control | Rebuilding scene graph, materials, picking, and loaders that three.js already provides | <!-- req:kicad-editor-0156 -->

VRML (`.wrl`) models parse server-side into the same mesh stream, so the <!-- req:kicad-editor-0074 -->
client sees one geometry format regardless of source.

### 7.5 KiCad file format parser <!-- req:kicad-editor-0075 -->

<!-- req:kicad-editor-0076 -->

| Option | Gains | Costs |
| --- | --- | --- |
| **Custom s-expression parser/serialiser (TypeScript, server)** — recommended | Grammar is small and documented; unknown-node preservation (§8) is a first-class feature; typed AST per document type; unit-testable against fixtures | Ours to maintain as KiCad formats evolve (fixture corpus catches drift) | <!-- req:kicad-editor-0157 -->
| Shell out to `kicad-cli` | Official parsing, official exports | GPL binary dependency, coarse API (files in/out), interactive editing still needs our own model — the parser work happens anyway | <!-- req:kicad-editor-0158 -->
| Existing JS KiCad parsers (npm) | Quick start | Coverage is partial (mostly board readers), maintenance varies, round-trip fidelity is the core requirement here | <!-- req:kicad-editor-0159 -->

### 7.6 Library format and content <!-- req:kicad-editor-0077 -->

<!-- req:kicad-editor-0078 -->

| Option | Gains | Costs |
| --- | --- | --- |
| **Native KiCad libraries** — recommended | Official symbol/footprint/3D libraries drop in unchanged; PCM packages install as-is; projects stay portable to KiCad | Library sizes are large (server-side storage + index, streamed chooser results) | <!-- req:kicad-editor-0160 -->
| Dockflow-native library format with KiCad import/export | Schema freedom | A second format to keep in sync forever; portability becomes a conversion instead of a property | <!-- req:kicad-editor-0161 -->

### 7.7 Smaller choices bundled for the same decision pass <!-- req:kicad-editor-0079 -->

- Gerber/drill writers: custom (formats are simple, golden-file tested) <!-- req:kicad-editor-0080 -->
  vs npm Gerber libraries (mostly readers/viewers). Recommendation: custom.
- DXF: custom reader/writer subset vs `dxf-parser` (MIT, read-only). <!-- req:kicad-editor-0081 -->
  Recommendation: `dxf-parser` for import, custom writer for export.
- Waveform plotting: custom canvas (matches panel styling) vs a charting <!-- req:kicad-editor-0082 -->
  library. Recommendation: custom, it is one specialised plot type.
- Barcode/QR board graphics: `qrcode` (MIT) server-side vs custom. <!-- req:kicad-editor-0083 -->
  Recommendation: `qrcode`.

## 8. File formats and round-trip fidelity <!-- req:kicad-editor-0084 -->

- Native formats: `.kicad_pro` (JSON), `.kicad_sch`, `.kicad_pcb`, <!-- req:kicad-editor-0085 -->
  `.kicad_sym`, `.kicad_mod`, `.kicad_dru`, `.kicad_wks`, `.kicad_prl`
  (s-expressions). Legacy KiCad formats and Eagle/Altium/OrCAD import per
  parity §10, each with a conversion report.
- The parser keeps unknown s-expression nodes verbatim in the AST and <!-- req:kicad-editor-0086 -->
  re-emits them on save, so newer KiCad fields survive a Dockflow edit.
- UUIDs and sheet-instance paths are stable across open/save; annotation <!-- req:kicad-editor-0087 -->
  and exclusion state round-trips; embedded symbols keep schematics
  self-contained exactly as KiCad writes them.
- Serialisation matches KiCad's formatting conventions (indentation, <!-- req:kicad-editor-0088 -->
  number formatting) so git diffs stay minimal and reviewable.
- Fidelity bar: fixture → Dockflow open → save → KiCad opens with zero <!-- req:kicad-editor-0089 -->
  errors and an empty semantic diff (§10).

## 9. Sequencing slices <!-- req:kicad-editor-0090 -->

**Recommendation: schematic first, PCB viewer early, PCB editor after.** <!-- req:kicad-editor-0091 -->
The schematic graph is the smaller, exact model — it proves the parser,
connectivity compiler, ERC, annotation, and netlist sync that the PCB
side then consumes. PCB geometry (kernel, DRC, router) is the deepest
engine work and lands best against a working netlist. A read-only PCB
viewer slice rides along early because rendering the board view model
validates the geometry pipeline before editing depends on it. The
alternative (PCB editor first) front-loads the hardest engine with the
least testable surface and leaves forward annotation — the feature that
makes it one designer instead of two tools — until last.

1. **Formats + fixtures.** S-expression parser/serialiser, document <!-- req:kicad-editor-0092 -->
   models, fixture corpus from KiCad 9, round-trip harness. Panel shell
   with project home and sub-editor tabs.
2. **Schematic viewer → editor.** Canvas rendering, placement, wires, <!-- req:kicad-editor-0093 -->
   buses, labels, hierarchy, fields; connectivity compiler; ERC;
   annotation; BOM. Symbol editor alongside (shared canvas).
3. **PCB viewer + DRC.** WebGL board rendering, layers/appearance, <!-- req:kicad-editor-0094 -->
   ratsnest, DRC engine, measure/inspect. Footprint editor alongside.
4. **Sync.** Forward/back annotation with change-report preview, <!-- req:kicad-editor-0095 -->
   cross-probing. The designer becomes one tool here.
5. **PCB placement + routing.** Footprint placement, interactive router <!-- req:kicad-editor-0096 -->
   (highlight → walk-around → push-and-shove), diff pairs, length
   tuning, zones/keepouts with server fill.
6. **Manufacturing outputs.** Gerber, drill, position, IPC-2581, ODB++, <!-- req:kicad-editor-0097 -->
   assembly/fabrication drawings, job sets, preflight. Gerber diff
   harness against KiCad plots.
7. **3D viewer.** three.js scene, OCCT STEP tessellation, VRML, STEP <!-- req:kicad-editor-0098 -->
   board export, collision check.
8. **Simulation + calculators.** ngspice server runs, waveform viewer, <!-- req:kicad-editor-0099 -->
   model editor; calculator suite.
9. **Libraries + PCM + scripting.** Official libraries, content manager, <!-- req:kicad-editor-0100 -->
   Python console/plugins (sandboxed), CLI parity, import translators.
10. **Parity sweep.** Remaining checklist sections top-down; i18n CS/SK <!-- req:kicad-editor-0101 -->
    completion; accessibility pass; verification corpus growth.

Each slice flips its parity boxes only with named verification, per the <!-- req:kicad-editor-0102 -->
checklist header.

## 10. Verification <!-- req:kicad-editor-0103 -->

- **Fixture corpus:** KiCad 9 projects covering every parity section — <!-- req:kicad-editor-0104 -->
  hierarchical schematics, multi-unit symbols, variants, diff pairs,
  length-tuned buses, zones with thermals, blind/buried vias, custom
  rules. Fixtures are committed with their KiCad version recorded.
- **Round-trip harness:** fixture → parse → serialise → semantic diff <!-- req:kicad-editor-0105 -->
  (AST-level, formatting-insensitive) plus KiCad-open check where a
  KiCad binary is available in CI.
- **ERC/DRC comparison:** marker sets (rule, severity, items, location) <!-- req:kicad-editor-0106 -->
  diffed against KiCad's own ERC/DRC JSON reports on the same fixtures.
- **Gerber diff:** Dockflow plot vs KiCad plot per layer — aperture and <!-- req:kicad-editor-0107 -->
  geometry comparison with a rendered-image diff as the visual backstop.
  Drill, position, and BOM outputs get golden-file comparisons.
- **Visual diff:** schematic/board renders vs KiCad SVG/PDF exports. <!-- req:kicad-editor-0108 -->
- **Engine tests:** connectivity, annotation, zone fill, clearance, and <!-- req:kicad-editor-0109 -->
  router unit suites server-side; smoke scripts follow the
  `.dev/scripts/*-smoke.ts` pattern and join `bun run verify`.

## 11. Hard limits (contract boundaries) <!-- req:kicad-editor-0110 -->

- Board scale target: 32 copper layers, 10k footprints, 100k track <!-- req:kicad-editor-0111 -->
  segments, streamed to the client in viewport chunks; DRC and zone fill
  run as cancellable server jobs with progress past interactive sizes.
- Simulation runs cap at a server time budget per run with partial <!-- req:kicad-editor-0112 -->
  waveform streaming; Monte Carlo runs batch server-side.
- Python plugins run sandboxed server-side with CPU/memory/time limits <!-- req:kicad-editor-0113 -->
  and a capability-scoped API (project documents, exports, checks).
- Import translators cover the documented subsets in parity §10 and <!-- req:kicad-editor-0114 -->
  report every approximated or dropped item in the conversion report.
- Co-authoring resolves conflicts server-side at edit-op granularity; <!-- req:kicad-editor-0115 -->
  simultaneous routing of the same net serialises through the assist
  tier with presence indicators.

## 12. Open decisions for the maintainer <!-- req:kicad-editor-0116 -->

1. Geometry kernel: Clipper2 WASM (recommended) vs custom TypeScript. <!-- req:kicad-editor-0117 -->
2. Autorouter: defer to its slice with Freerouting/DSN leading <!-- req:kicad-editor-0118 -->
   (recommended) vs commit now.
3. SPICE: ngspice server binary (recommended) vs WASM. <!-- req:kicad-editor-0119 -->
4. 3D: three.js + OCCT server tessellation (recommended) vs client WASM. <!-- req:kicad-editor-0120 -->
5. Parser: custom s-expression (recommended) vs `kicad-cli` subprocess. <!-- req:kicad-editor-0121 -->
6. Libraries: native KiCad formats + PCM (recommended). <!-- req:kicad-editor-0122 -->
7. Sequencing: schematic-first with early PCB viewer (recommended) vs <!-- req:kicad-editor-0123 -->
   PCB-editor-first.
8. Bundled small choices in §7.7 (Gerber custom, DXF split, waveform <!-- req:kicad-editor-0124 -->
   custom, `qrcode`).
