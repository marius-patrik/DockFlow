# Requirements

Implemented Dockflow behaviour lives here: every implemented panel and
system has current requirements (purpose, user-visible behaviour, API
and data, configuration, invariants, verification), alongside the
feature-by-feature parity, UX, styling-engine, anyone, customisation,
and improvement checklists. A box flips only when the item is
implemented and verified end to end; compound boxes flip only when
every clause verifies. Counts are measured by
`bun .dev/scripts/parity-count.ts`, never restated as the record.

Future work is a plan in `.agents/plans/`, linked from the owning
requirements file. A contract is either a plan (future) or requirements
(implemented); there is no contracts directory. Product status lives in
`.agents/PRD.md`, the work list in GitHub issues, and architecture
decisions in `.agents/decisions/`.

A change that adds a panel or system, or changes its behaviour, API,
persistence, or configuration, updates its requirements in the same
change. Coverage is gate-tested against the panel registry
(`.dev/tests/unit/requirements-coverage.test.ts`).

## Panels

- [Explorer](files.md)
- [Source Control](git.md)
- [Repository / GitHub](github.md)
- [Diagram](flow.md)
- [Database](data.md)
- [Agent](agent.md)
- [Browser](browser.md)
- [Keychain](keychain.md)
- [Document / Word](document.md)
- [Image](image.md)
- [Slide / PowerPoint](slide.md)
- [Sheet / Excel](sheet.md)
- [Vector / Illustrator](illustrator.md)
- [Terminal](terminal.md)
- [Problems](problems.md)
- [Remote](remote.md)
- [3D Model / Blender](blender.md)
- [PCB / KiCad](kicad.md)
- [CAD](cad.md)
- [Music](music.md)
- [Video](video.md)
- [Preferences](settings.md)
- [Layout editor](layout.md)
- [Appearance](appearance.md)

## Dynamic tabs and systems

- [Code editor and search tabs](editor.md)
- [Shell](shell.md)
- [Settings and theme](settings-theme.md)
- [Authentication](auth.md)
- [Data, server, and API](data-server-api.md)
- [Security](security.md)
- [Internationalisation and help](i18n-help.md)
- [Native shell and updates](native-updates.md)
- [Quality and CI](quality-ci.md)

## Checklists and reference

- [Database programme](database.md)
- [CAD / Fusion 360](fusion360.md)
- [Game development](game.md)
- [Image / Photoshop](photoshop.md)
- [Project management](project-management.md)
- [Code / VS Code](vscode.md)
- [UX programme](ux.md)
- [Styling engine](styling-engine.md)
- [Anyone](anyone.md)
- [Customisation](customization.md)
- [Improvements](improvements.md)
- [Parity status inventories](parity-status.md)
- [Architecture](architecture.md)
- [Gotchas](gotchas.md)
- [Code quality](code-quality.md)
- [Golden-task eval](golden-tasks.md)
- [Golden eval runs](golden-eval-runs.md)

## Complete index

Every requirements file, grouped by family, generated from this
directory by `bun run docs:index` (checked in verify's docs
shard). The sections above are curated entry points; this is the
complete index of record. Do not hand-edit between the markers.

<!-- generated-index:start -->

177 documents, generated from this directory.

### agent (1)

- [agent.md](agent.md) — Agent requirements (`agent`)

### anyone (1)

- [anyone.md](anyone.md) — Anyone requirements

### appearance (1)

- [appearance.md](appearance.md) — Appearance — panel requirements

### architecture (1)

- [architecture.md](architecture.md) — Architecture notes (moved from AGENTS.md, autonomy phase 2 split)

### async (1)

- [async-ownership.md](async-ownership.md) — async ownership

### auth (1)

- [auth.md](auth.md) — Auth requirements — status: implemented for email/password, TOTP, passkeys, and GitHub own OAuth app + device flow + PAT; Google/Apple deferred

### blender (8)

- [blender-animation.md](blender-animation.md) — Blender animation — contract (parity §13, slice 31)
- [blender-armature.md](blender-armature.md) — Blender armature & rigging — contract (parity §12, slice 30)
- [blender-editor.md](blender-editor.md) — Blender-parity 3D editor panel — umbrella contract
- [blender-geometry-nodes.md](blender-geometry-nodes.md) — Geometry Nodes core (slice 27, parity §9)
- [blender-grease-pencil.md](blender-grease-pencil.md) — Blender Grease Pencil — contract (parity §14, slice 32)
- [blender-particles.md](blender-particles.md) — Particles & Hair core (slice 28, parity §10)
- [blender-physics.md](blender-physics.md) — Physics & Simulation core (slice 29, parity §11)
- [blender.md](blender.md) — Blender — Blender Parity Checklist

### browser (2)

- [browser-keychain-trust-boundary.md](browser-keychain-trust-boundary.md) — Browser / keychain trust boundary
- [browser.md](browser.md) — Browser requirements (`browser`)

### cad (17)

- [cad-accessibility-i18n.md](cad-accessibility-i18n.md) — CAD accessibility & internationalisation — contract (Fusion parity §18 + §19 core, slice 17)
- [cad-bodies.md](cad-bodies.md) — CAD bodies & components in modelling — contract (Fusion parity §4)
- [cad-draft-combine.md](cad-draft-combine.md) — CAD draft / combine / move / align depth — contract (Fusion parity §4, slice 31)
- [cad-dress-up.md](cad-dress-up.md) — CAD dress-up depth: fillet + chamfer — contract (Fusion parity §4, slice 29)
- [cad-export.md](cad-export.md) — CAD export breadth — contract (Fusion parity §1, slice 23)
- [cad-form.md](cad-form.md) — CAD form / T-spline sculpting — contract (Fusion parity §6, slice 33)
- [cad-history-depth.md](cad-history-depth.md) — CAD history depth — contract (Fusion parity §9, slice 34)
- [cad-hole-thread.md](cad-hole-thread.md) — CAD hole + thread depth — contract (Fusion parity §4, slice 28)
- [cad-import.md](cad-import.md) — CAD import breadth — contract (Fusion parity §1, slice 22)
- [cad-patterns.md](cad-patterns.md) — CAD patterns & mirror depth — contract (Fusion parity §4, slice 30)
- [cad-sketch-dimensions.md](cad-sketch-dimensions.md) — CAD sketch dimensions + constraint glyphs — contract (Fusion parity §3, slice 27)
- [cad-sketch-geometry.md](cad-sketch-geometry.md) — CAD sketch geometry — contract (Fusion parity §3, slice 25)
- [cad-sketch-planes.md](cad-sketch-planes.md) — CAD sketch planes, roles, text and projection — contract (Fusion parity §3, slice 26)
- [cad-surfaces.md](cad-surfaces.md) — CAD surfaces: creation, boundary editing, depth & analysis — contract (Fusion parity §5, slice 32)
- [cad-viewport-interaction.md](cad-viewport-interaction.md) — CAD viewport interaction depth — contract (Fusion parity §2 remainder + §1 close, slice 35)
- [cad-viewport.md](cad-viewport.md) — CAD viewport, navigation, selection — contract (Fusion parity §2, slice 24)
- [cad.md](cad.md) — CAD — panel requirements

### code (1)

- [code-quality.md](code-quality.md) — Code quality — current state + refactor queue

### customization (1)

- [customization.md](customization.md) — Customisation requirements

### data (2)

- [data-server-api.md](data-server-api.md) — Data, server, and API requirements — status: implemented; database-foundations wiring is backlog
- [data.md](data.md) — Database requirements (`data`)

### database (1)

- [database.md](database.md) — DB programme — PostgreSQL + Drizzle checklist

### document (34)

- [document-accessibility.md](document-accessibility.md) — Document requirements — Accessibility (§17)
- [document-arrange.md](document-arrange.md) — Document requirements — Layout > Arrange (§6)
- [document-charts.md](document-charts.md) — Document requirements — Charts (Insert > Illustrations)
- [document-code-merge.md](document-code-merge.md) — Document requirements — Document + Code merge
- [document-collaboration.md](document-collaboration.md) — Document requirements — collaboration / co-authoring (§21)
- [document-content-controls.md](document-content-controls.md) — Document requirements — Content Controls (§11)
- [document-design.md](document-design.md) — Document requirements — Design tab (Word §5)
- [document-dictate-editor.md](document-dictate-editor.md) — Document requirements — Dictate + Editor pane
- [document-draw.md](document-draw.md) — Document requirements — Draw (Word parity §4)
- [document-equations.md](document-equations.md) — Document requirements — Equations (§16)
- [document-fields.md](document-fields.md) — Document requirements — Fields (§11)
- [document-file-formats.md](document-file-formats.md) — Document requirements — file formats & round-trip fidelity (§22)
- [document-header-footer.md](document-header-footer.md) — Document requirements — Insert > Header & Footer
- [document-insert-pages.md](document-insert-pages.md) — Document requirements — Insert > Pages
- [document-insert-pictures.md](document-insert-pictures.md) — Document requirements — Insert > Illustrations > Pictures (Word parity §3)
- [document-insert-tables.md](document-insert-tables.md) — Document requirements — Insert > Tables (Word parity §3)
- [document-insert-text.md](document-insert-text.md) — Document requirements — Insert > Text
- [document-keyboard-shortcuts.md](document-keyboard-shortcuts.md) — Document requirements — keyboard shortcuts (Word parity §19)
- [document-layout.md](document-layout.md) — Document requirements — Layout tab (§6)
- [document-links.md](document-links.md) — Document requirements — Insert > Links (Word parity §3)
- [document-lists.md](document-lists.md) — Document requirements — §15 Lists & Multilevel
- [document-macros.md](document-macros.md) — Document requirements — macros / VBA status (§20)
- [document-mailings.md](document-mailings.md) — Document requirements — §8 Mailings
- [document-printing.md](document-printing.md) — Document requirements — Printing (§18)
- [document-references.md](document-references.md) — Document requirements — §7 References
- [document-review.md](document-review.md) — Document requirements — Review (§9)
- [document-sections.md](document-sections.md) — Document requirements — Sections, Headers & Footers (§12)
- [document-shapes-icons.md](document-shapes-icons.md) — Document requirements — Insert > Illustrations > Shapes & Icons (Word parity §3)
- [document-smartart.md](document-smartart.md) — Document requirements — SmartArt (Insert > Illustrations)
- [document-style-sets.md](document-style-sets.md) — Document requirements — styles & style sets (§13)
- [document-symbols.md](document-symbols.md) — Document requirements — Insert > Symbols
- [document-tables.md](document-tables.md) — Document requirements — Tables (§14)
- [document-view.md](document-view.md) — Document requirements — View (§10)
- [document.md](document.md) — Document — Microsoft Word Parity Checklist

### editor (1)

- [editor.md](editor.md) — Editor and search tabs (dynamic) — requirements

### files (1)

- [files.md](files.md) — Explorer requirements (`files`)

### flow (1)

- [flow.md](flow.md) — Diagram requirements (`flow`)

### fusion360 (2)

- [fusion360-editor.md](fusion360-editor.md) — CAD editor (Fusion 360 parity) — umbrella contract
- [fusion360.md](fusion360.md) — CAD — Autodesk Fusion 360 Parity Checklist

### game (1)

- [game.md](game.md) — Game Development — Godot + Unity + Unreal (workflow) Parity Checklist

### git (1)

- [git.md](git.md) — Source Control requirements (`git`)

### github (1)

- [github.md](github.md) — GitHub — Full Client Parity Checklist

### global (1)

- [global-toolbar.md](global-toolbar.md) — global toolbar

### golden (2)

- [golden-eval-runs.md](golden-eval-runs.md) — Golden eval runs
- [golden-tasks.md](golden-tasks.md) — Golden-task eval set

### gotchas (1)

- [gotchas.md](gotchas.md) — Gotchas

### i18n (1)

- [i18n-help.md](i18n-help.md) — Internationalisation and help requirements — status: implemented for EN/CS/SK, language packs and in-app help

### illustrator (1)

- [illustrator.md](illustrator.md) — Illustrator — Adobe Illustrator Parity Checklist

### image (1)

- [image.md](image.md) — Image requirements — status: partial

### improvements (1)

- [improvements.md](improvements.md) — Improvements — current candidates

### keychain (1)

- [keychain.md](keychain.md) — Keychain requirements (`keychain`)

### kicad (4)

- [kicad-custom-rules.md](kicad-custom-rules.md) — KiCad custom design rules (`.kicad_dru`) — slice 35 contract
- [kicad-design-rule-settings.md](kicad-design-rule-settings.md) — KiCad design-rule settings depth — slice 36 contract
- [kicad-placement-depth.md](kicad-placement-depth.md) — KiCad placement depth — slice 37 contract
- [kicad.md](kicad.md) — KiCad — PCB Designer Parity Checklist

### layout (2)

- [layout-edit-everything.md](layout-edit-everything.md) — Layout edit mode: everything editable
- [layout.md](layout.md) — Layout editor — panel requirements

### login (1)

- [login-2fa.md](login-2fa.md) — Login flow polish + two-factor authentication

### motion (1)

- [motion-and-focus.md](motion-and-focus.md) — Motion, micro-interactions and keyboard focus — requirements

### music (22)

- [music-accessibility.md](music-accessibility.md) — Music accessibility & input (slice 24)
- [music-acquisition.md](music-acquisition.md) — Music acquisition depth (slice 45)
- [music-app.md](music-app.md) — Music app — umbrella contract (Spotify + Apple Music parity, personal files)
- [music-browsing-depth.md](music-browsing-depth.md) — Music browsing depth (slice 36)
- [music-catalogue-depth.md](music-catalogue-depth.md) — Music catalogue depth — Discogs, artist/album pages, wishlist (slice 35)
- [music-dynamic-mixes.md](music-dynamic-mixes.md) — Music dynamic mixes (slice 38)
- [music-formats.md](music-formats.md) — Music formats & codecs (slice 28)
- [music-library-health.md](music-library-health.md) — Music library health (slice 30)
- [music-library-sources.md](music-library-sources.md) — Music library sources & ingestion (slice 39)
- [music-lyrics-depth.md](music-lyrics-depth.md) — Music lyrics depth (slice 40)
- [music-mcp-automation.md](music-mcp-automation.md) — Music MCP & automation (slice 23)
- [music-metadata-depth.md](music-metadata-depth.md) — Music metadata & artwork depth (slice 29)
- [music-performance.md](music-performance.md) — Music performance & scale (slice 25)
- [music-playback-engine.md](music-playback-engine.md) — Music playback engine depth (slice 32)
- [music-playlist-depth.md](music-playlist-depth.md) — Music playlist depth (slice 37)
- [music-podcast-depth.md](music-podcast-depth.md) — Music podcast & audiobook depth (slice 41)
- [music-privacy.md](music-privacy.md) — Music privacy, safety & legal (slice 26)
- [music-remote-sources.md](music-remote-sources.md) — Music free & legal remote sources (slice 33)
- [music-residency-depth.md](music-residency-depth.md) — Music library residency depth — client-device sources (slice 44)
- [music-residency.md](music-residency.md) — Music library residency — locations model (slice 34)
- [music-settings-depth.md](music-settings-depth.md) — Music settings depth (slice 27)
- [music.md](music.md) — Music — Spotify + Apple Music Parity (and more) Checklist

### native (1)

- [native-updates.md](native-updates.md) — Native shell and updates requirements — status: implemented for the Tauri shell, releases and signed host update manifests; in-app host update apply planned

### parity (1)

- [parity-status.md](parity-status.md) — Parity status inventories

### passkeys (1)

- [passkeys.md](passkeys.md) — Passkey support (WebAuthn)

### photoshop (1)

- [photoshop.md](photoshop.md) — Image Editor — Adobe Photoshop Parity Checklist

### problems (1)

- [problems.md](problems.md) — Problems requirements — status: implemented

### project (1)

- [project-management.md](project-management.md) — Project Management — Jira + Linear + Asana + ClickUp + MS Project Parity Checklist

### quality (1)

- [quality-ci.md](quality-ci.md) — Quality and CI requirements — status: implemented

### release (1)

- [release-assets.md](release-assets.md) — Release assets — requirements

### remote (1)

- [remote.md](remote.md) — Remote requirements — status: partial

### repo (1)

- [repo-selector.md](repo-selector.md) — Repo selector — requirements

### security (1)

- [security.md](security.md) — Security requirements — status: implemented; companion browser extension is later direction

### server (1)

- [server-processing-phase-1.md](server-processing-phase-1.md) — Server processing — phase 1: PDF + Typst serialization

### service (1)

- [service-keys.md](service-keys.md) — Per-user service keys in Keychain — contract

### settings (2)

- [settings-theme.md](settings-theme.md) — Settings and theme requirements — status: implemented, with profile folder mirroring partial
- [settings.md](settings.md) — Preferences (settings) — panel requirements

### setup (1)

- [setup-state.md](setup-state.md) — Setup state + sync status (IMPROVEMENTS P0 #1, #2 element)

### sheet (22)

- [sheet-audit.md](sheet-audit.md) — Sheet requirements — Formulas > Formula Auditing
- [sheet-calculation.md](sheet-calculation.md) — Sheet requirements — Formulas > Calculation
- [sheet-cell-styles.md](sheet-cell-styles.md) — Sheet requirements — Home Styles: cell styles core
- [sheet-charts.md](sheet-charts.md) — Sheet requirements — Insert > Charts core
- [sheet-clipboard.md](sheet-clipboard.md) — Sheet requirements — Home Clipboard, Fill, AutoSum
- [sheet-find-replace.md](sheet-find-replace.md) — Sheet requirements — Find & Replace, Go To, Go To Special
- [sheet-forecast.md](sheet-forecast.md) — Sheet requirements — Data > Forecast
- [sheet-format.md](sheet-format.md) — Sheet requirements — Home Font, Alignment, Number formatting
- [sheet-functions.md](sheet-functions.md) — Sheet requirements — Function library breadth + Insert Function
- [sheet-links-symbols.md](sheet-links-symbols.md) — Sheet requirements — Insert > Links & Symbols
- [sheet-outline.md](sheet-outline.md) — Sheet requirements — Data > Outline & Subtotal
- [sheet-page-setup.md](sheet-page-setup.md) — Sheet requirements — Page Layout > Page Setup & Scale to Fit
- [sheet-review.md](sheet-review.md) — Sheet requirements — Review: Comments, Notes, Statistics, Accessibility
- [sheet-sort-filter.md](sheet-sort-filter.md) — Sheet requirements — Sort & Filter, Data Tools core
- [sheet-structure.md](sheet-structure.md) — Sheet requirements — Cells structural operations
- [sheet-styles.md](sheet-styles.md) — Sheet requirements — Home Styles (cell styles + table styles)
- [sheet-tables.md](sheet-tables.md) — Sheet requirements — Insert > Tables (bound Table objects)
- [sheet-themes.md](sheet-themes.md) — Sheet requirements — Page Layout > Themes
- [sheet-view.md](sheet-view.md) — Sheet requirements — View: Workbook Views, Show, Zoom, Window
- [sheet-what-if.md](sheet-what-if.md) — Sheet requirements — Data Tools: What-If, Consolidate, Flash Fill
- [sheet-workbook-file.md](sheet-workbook-file.md) — Sheet requirements — workbook file / Backstage core
- [sheet.md](sheet.md) — Sheet — Excel Parity Checklist

### shell (1)

- [shell.md](shell.md) — Shell requirements — status: implemented

### slide (3)

- [slide-show.md](slide-show.md) — Slide §8 Slide Show (slice 18)
- [slide-transitions.md](slide-transitions.md) — Slide §6 Transitions (slice 16)
- [slide.md](slide.md) — Slide — PowerPoint Parity Checklist

### streaming (1)

- [streaming-caps.md](streaming-caps.md) — streaming caps, one SSRF guard, redirect credential policy

### styling (4)

- [styling-engine.md](styling-engine.md) — Styling engine — interface inventory + shared parameter checklist
- [styling-geometry-probe.md](styling-geometry-probe.md) — Styling slice: live geometry probe (§X authoring + §Y assertions)
- [styling-minimize-effect.md](styling-minimize-effect.md) — Styling §H/§N — window minimize effect + minimise into icon
- [styling-structured-editors.md](styling-structured-editors.md) — Styling: structured theme-var editors + where-used

### terminal (1)

- [terminal.md](terminal.md) — Terminal requirements — status: implemented

### test (1)

- [test-floor.md](test-floor.md) — Test floor — requirements

### typed (1)

- [typed-trpc-boundaries.md](typed-trpc-boundaries.md) — Typed tRPC boundaries — requirements

### ux (1)

- [ux.md](ux.md) — Dockflow — Production-Grade UX Programme

### video (6)

- [video-cast-dlna.md](video-cast-dlna.md) — Video UPnP/DLNA, Cast & Renderers (slice 20, §24)
- [video-disc-navigation.md](video-disc-navigation.md) — Video slice 22 — Disc Navigation Depth (§22 remainder)
- [video-extensions-control.md](video-extensions-control.md) — Video slice 21 — Extensions, Scripting & Control Interfaces (§25)
- [video-player.md](video-player.md) — Video player — umbrella contract (VLC parity)
- [video-sout-watch.md](video-sout-watch.md) — Video stream output + watch together (slice 19, §21/§20/§32)
- [video.md](video.md) — Video Player — VLC Parity Checklist (and more)

### vscode (1)

- [vscode.md](vscode.md) — VS Code — Full Parity Checklist

<!-- generated-index:end -->
