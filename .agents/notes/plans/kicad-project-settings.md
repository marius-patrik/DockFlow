# KiCad project settings (slice 39)

Contract for parity §1 Project settings remainder (414 checked /
117 open on slice 38): net classes at project level, board design
rules/constraints, text and graphics defaults, field name templates,
library tables, simulation model library paths, 3D model search
paths — all persisted in the project document, not panel-local state.

## Model (`src/lib/kicad/project-settings.ts`, pure)

Typed views over the `.kicad_pro` JSON (`KicadProject.raw`); unknown
keys survive every write (project.ts preservation rule).

- **Net classes** — `net_settings.classes[]` in KiCad shape
  (name/clearance/track_width/via_diameter/via_drill/
  diff_pair_width/diff_pair_gap/priority/pcb_color/schematic_color/
  bus_width/wire_width/line_style/microvia_*), plus
  `netclass_patterns[]` (`{netclass, pattern}`) and
  `netclass_assignments` (`{net: [class, …]}`) mapping to/from the
  shared `NetClass` type (patterns/members). Default class always
  present; duplicate names (case-insensitive) refused; removing a
  class drops its patterns/assignments; renaming rewrites them.
- **Board constraints** — `board.design_settings.rules[]` entries
  `{name, value}` for the `GlobalConstraints` keys (min_clearance,
  min_track_width, min_via_diameter, min_via_drill,
  min_annular_ring, hole_to_hole, copper_to_edge, silk_clearance,
  min_text_height, min_text_thickness, max_diff_pair_skew) with
  junk-tolerant read (missing/invalid → board-setup defaults,
  negative clamped to 0). Validation reports constraints looser
  than the Default net class (clearance/track/via) as warnings.
- **Text/graphics defaults** — schematic from
  `schematic.drawing` (default_text_size, default_line_thickness,
  pin_symbol_size, junction_size_choice, label_size_ratio,
  text_offset_ratio); board from `board.design_settings.defaults`
  (text_size, text_thickness, line_width, silk_text_size,
  copper_text_size, dimension units/format). Positive-clamped.
- **Field name templates** — `schematic.drawing.field_names[]`
  `{name, visible}`; add/rename/remove/reorder, duplicates refused,
  the four built-ins (Reference/Value/Footprint/Datasheet) always
  listed first and cannot be removed.
- **Library tables** — project scope entries round-trip through the
  existing `sym-lib-table`/`fp-lib-table` engine
  (`library-manager.ts`); this slice adds the project-settings view:
  global + project entries resolved with project shadowing,
  integrity issues, and pinned libraries
  (`libraries.pinned_symbol_libs`/`pinned_footprint_libs` in
  `.kicad_pro`) read/write.
- **Simulation model paths** — `schematic.spice_library_paths[]`
  (ordered, deduped) plus `spice_external_command` and
  `spice_adjust_passive_vals` read/write.
- **3D model search paths** — `board.model_search_paths[]`
  (ordered, deduped, `${KIPRJMOD}`/`${KICAD9_3DMODEL_DIR}`
  expansion via `expandPathVariables` for display/resolution).

Path lists: trim, drop empties, dedupe keeping first, cap 64,
each ≤ 1024 chars. All reads junk-tolerant; all writes return the
updated project plus a message, never mutate the input raw.

## Server (auto-MCP `kicad.projectSettings.*`)

`read` (project JSON text → typed settings + validation),
`write` (project JSON text + settings patch → serialized
`.kicad_pro` text), `validate`, `resolvePaths` (sim/3D expansion),
`libraryTables` (global+project table texts → resolved entries +
integrity + pinned). Bounded zod inputs.

## Panel

New **Project settings** section in the Project sub-editor:
net-class table (add/remove, clearance/track/via/diff-pair/priority
edit), board constraints grid, schematic+board text defaults,
field-name templates list, simulation + 3D path lists, pinned
libraries readout, validation messages, and `.kicad_pro`
download/import so settings persist to the real project file.
EN/CS/SK strings.

## Verification

Unit tests `tests/unit/kicad-project-settings.test.ts`: default
round-trip, net-class add/rename/remove with pattern/assignment
rewrite, constraint junk/clamp/validation, text defaults clamp,
field templates built-ins/duplicates/reorder, path dedupe/cap/
expansion, pinned libraries, unknown-key preservation.
Smoke checks in `scripts/kicad-smoke.ts` (slice-39).
