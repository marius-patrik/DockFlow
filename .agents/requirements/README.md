# Requirements <!-- req:readme-0001 -->

Implemented Dockflow behaviour lives here: every implemented panel and <!-- req:readme-0002 -->
system has current requirements (purpose, user-visible behaviour, API
and data, configuration, invariants, verification), alongside the
feature-by-feature parity, UX, styling-engine, anyone, customisation,
and improvement checklists. A box flips only when the item is
implemented and verified end to end; compound boxes flip only when
every clause verifies. Checkbox state matches row text: a checked row
carries no remainder clause, and an open row with an implemented subset
names what remains (`— Remaining: … Implemented part: …`), splitting
compound rows into a checked part and an open `<behaviour>: remaining
part` row. The gate is `.dev/scripts/requirements-state.ts`
(`--write` reconciles, preserving row ids). Rows state behaviour, not
history: no slice/batch references, dates, branch names, restated
checkbox counts, or source/test paths in checkbox rows; prose contracts
may name source paths that exist. The gate is
`.dev/scripts/requirements-detail.ts` (`--write` strips/derives).
Counts are measured by
`bun .dev/scripts/parity-count.ts`, never restated as the record.

Future work is a live plan in the owning GitHub issue, linked from the owning <!-- req:readme-0003 -->
requirements file. A contract is either a plan (future) or requirements
(implemented); there is no contracts directory. Product status lives in
`.agents/PRD.md`, the work list in GitHub issues, and architecture
decisions in `.agents/decisions/`.

Former plan index and retention rule (former plan: README.md; disposition: semantic-successor): superseded by this index, the generated complete index below, and the live-plans rule in `.agents/AGENTS.md`; the former index rows are navigation, not contract. <!-- req:readme-0078 -->

A change that adds a panel or system, or changes its behaviour, API, <!-- req:readme-0004 -->
persistence, or configuration, updates its requirements in the same
change. Coverage is gate-tested against the panel registry
(`.dev/tests/unit/requirements-coverage.test.ts`).

## Row identity <!-- req:readme-0005 -->

Every block in every file here — heading, checkbox, bullet, numbered <!-- req:readme-0006 -->
item, prose paragraph, quote, table, code block, rule, frontmatter —
is one enumerable row carrying a stable `req:<slug>-<number>` id in
an HTML comment on its first line (standalone carrier comment before
code/table/rule blocks, YAML comment inside frontmatter). The canonical
schema, parser, validator and id allocator live in
`.dev/scripts/requirements-rows.ts` and nowhere else; `index.json`
beside this file and the parity counts are generated from that
enumeration, never hand-maintained. An id travels with its row across
edits, state flips, moves and file renames; new rows take the next
free number via `bun .dev/scripts/requirements-rows.ts --assign`,
then `--write-index`. The gate (`--check`, unit-tested in
`.dev/tests/unit/requirements-rows.test.ts`) fails on a missing,
duplicate or malformed id, an unclassified line, or a stale index.

## Panels <!-- req:readme-0007 -->

- [Explorer](files.md) <!-- req:readme-0008 -->
- [Source Control](git.md) <!-- req:readme-0009 -->
- [Repository / GitHub](github.md) <!-- req:readme-0010 -->
- [Diagram](flow.md) <!-- req:readme-0011 -->
- [Database](data.md) <!-- req:readme-0012 -->
- [Agent](agent.md) <!-- req:readme-0013 -->
- [Browser](browser.md) <!-- req:readme-0014 -->
- [Keychain](keychain.md) <!-- req:readme-0015 -->
- [Document / Word](document.md) <!-- req:readme-0016 -->
- [Image](image.md) <!-- req:readme-0017 -->
- [Slide / PowerPoint](slide.md) <!-- req:readme-0018 -->
- [Sheet / Excel](sheet.md) <!-- req:readme-0019 -->
- [Vector / Illustrator](illustrator.md) <!-- req:readme-0020 -->
- [Terminal](terminal.md) <!-- req:readme-0021 -->
- [Problems](problems.md) <!-- req:readme-0022 -->
- [Remote](remote.md) <!-- req:readme-0023 -->
- [3D Model / Blender](blender.md) <!-- req:readme-0024 -->
- [PCB / KiCad](kicad.md) <!-- req:readme-0025 -->
- [CAD](cad.md) <!-- req:readme-0026 -->
- [Music](music.md) <!-- req:readme-0027 -->
- [Video](video.md) <!-- req:readme-0028 -->
- [Preferences — the one Settings app](settings.md) <!-- req:readme-0029 -->
- [Layout editor (Settings app view)](layout.md) <!-- req:readme-0030 -->
- [Appearance (Settings app sections/views)](appearance.md) <!-- req:readme-0031 -->

## Dynamic tabs and systems <!-- req:readme-0032 -->

- [Code editor and search tabs](editor.md) <!-- req:readme-0033 -->
- [Language servers (LSP)](lsp.md) <!-- req:readme-0066 -->
- [Shell](shell.md) <!-- req:readme-0034 -->
- [Settings and theme](settings-theme.md) <!-- req:readme-0035 -->
- [Authentication](auth.md) <!-- req:readme-0036 -->
- [Data, server, and API](data-server-api.md) <!-- req:readme-0037 -->
- [Security](security.md) <!-- req:readme-0038 -->
- [Internationalisation and help](i18n-help.md) <!-- req:readme-0039 -->
- [Native shell and updates](native-updates.md) <!-- req:readme-0040 -->
- [Quality and CI](quality-ci.md) <!-- req:readme-0041 -->
- [Autonomy](autonomy.md) <!-- req:readme-0071 -->
- [Cordis plugin system](cordis.md) <!-- req:readme-0067 -->
- [Multipackage workspace](multipackage.md) <!-- req:readme-0068 -->
- [Custom links](custom-links.md) <!-- req:readme-0069 -->
- [YAML data format](yaml.md) <!-- req:readme-0070 -->

## Checklists and reference <!-- req:readme-0042 -->

- [Database programme](database.md) <!-- req:readme-0043 -->
- [CAD / Fusion 360](fusion360.md) <!-- req:readme-0044 -->
- [Game development](game.md) <!-- req:readme-0045 -->
- [Image / Photoshop](photoshop.md) <!-- req:readme-0046 -->
- [Project management](project-management.md) <!-- req:readme-0047 -->
- [Code / VS Code](vscode.md) <!-- req:readme-0048 -->
- [UX programme](ux.md) <!-- req:readme-0049 -->
- [Styling engine](styling-engine.md) <!-- req:readme-0050 -->
- [Anyone](anyone.md) <!-- req:readme-0051 -->
- [Customisation](customization.md) <!-- req:readme-0052 -->
- [Improvements](improvements.md) <!-- req:readme-0053 -->
- [Parity status inventories](parity-status.md) <!-- req:readme-0054 -->
- [Native commands inventory](commands-inventory.md) <!-- req:readme-0072 -->
- [Settings inventory](settings-inventory.md) <!-- req:readme-0073 -->
- [tRPC inventory](trpc-inventory.md) <!-- req:readme-0074 -->
- [Live work](live-work.md) <!-- req:readme-0075 -->
- [Plans to requirements coverage](plans-coverage.md) <!-- req:readme-0076 -->
- [Document contract](document-contract.md) <!-- req:readme-0077 -->
- [Architecture](architecture.md) <!-- req:readme-0055 -->
- [Gotchas](gotchas.md) <!-- req:readme-0056 -->
- [Code quality](code-quality.md) <!-- req:readme-0057 -->
- [Golden-task eval](golden-tasks.md) <!-- req:readme-0058 -->
- [Golden eval runs](golden-eval-runs.md) <!-- req:readme-0059 -->

## Complete index <!-- req:readme-0060 -->

Every requirements file, grouped by family, generated from this <!-- req:readme-0061 -->
directory by `bun run docs:index` (checked in verify's docs
shard). The sections above are curated entry points; this is the
complete index of record. Do not hand-edit between the markers.

<!-- generated-index:start -->

276 documents, generated from this directory.

### agent (1)

- [agent.md](agent.md) — Agent requirements (`agent`) <!-- req:agent-0001 -->

### anyone (2)

- [anyone-ssh-and-invites.md](anyone-ssh-and-invites.md) — Anyone: per-user SSH access + invite flow — plan & contract <!-- req:anyone-ssh-and-invites-0001 -->
- [anyone.md](anyone.md) — Anyone requirements <!-- req:anyone-0001 -->

### app (1)

- [app-version-display.md](app-version-display.md) — App version display <!-- req:app-version-display-0001 -->

### appearance (1)

- [appearance.md](appearance.md) — Appearance — Settings app view requirements <!-- req:appearance-0001 -->

### architecture (1)

- [architecture.md](architecture.md) — Architecture notes (moved from AGENTS.md, autonomy phase 2 split) <!-- req:architecture-0001 -->

### async (1)

- [async-ownership.md](async-ownership.md) — async ownership <!-- req:async-ownership-0001 -->

### auth (1)

- [auth.md](auth.md) — Auth requirements — status: implemented for email/password, TOTP, passkeys, and GitHub OAuth only; Google/Apple deferred

### autonomy (1)

- [autonomy.md](autonomy.md) — Autonomy requirements — status: implemented phases 1-2; Stryker dependency approval outstanding

### blender (8)

- [blender-animation.md](blender-animation.md) — Blender animation — contract (parity §13, slice 31) <!-- req:blender-animation-0001 -->
- [blender-armature.md](blender-armature.md) — Blender armature & rigging — contract (parity §12, slice 30) <!-- req:blender-armature-0001 -->
- [blender-editor.md](blender-editor.md) — Blender-parity 3D editor panel — umbrella contract <!-- req:blender-editor-0001 -->
- [blender-geometry-nodes.md](blender-geometry-nodes.md) — Geometry Nodes core (slice 27, parity §9) <!-- req:blender-geometry-nodes-0001 -->
- [blender-grease-pencil.md](blender-grease-pencil.md) — Blender Grease Pencil — contract (parity §14, slice 32) <!-- req:blender-grease-pencil-0001 -->
- [blender-particles.md](blender-particles.md) — Particles & Hair core (slice 28, parity §10) <!-- req:blender-particles-0001 -->
- [blender-physics.md](blender-physics.md) — Physics & Simulation core (slice 29, parity §11) <!-- req:blender-physics-0001 -->
- [blender.md](blender.md) — Blender — Blender Parity Checklist <!-- req:blender-0001 -->

### browser (2)

- [browser-keychain-trust-boundary.md](browser-keychain-trust-boundary.md) — Browser / keychain trust boundary <!-- req:browser-keychain-trust-boundary-0001 -->
- [browser.md](browser.md) — Browser requirements (`browser`) <!-- req:browser-0001 -->

### cad (18)

- [cad-accessibility-i18n.md](cad-accessibility-i18n.md) — CAD accessibility & internationalisation — contract (Fusion parity §18 + §19 core, slice 17) <!-- req:cad-accessibility-i18n-0001 -->
- [cad-bodies.md](cad-bodies.md) — CAD bodies & components in modelling — contract (Fusion parity §4) <!-- req:cad-bodies-0001 -->
- [cad-draft-combine.md](cad-draft-combine.md) — CAD draft / combine / move / align depth — contract (Fusion parity §4, slice 31) <!-- req:cad-draft-combine-0001 -->
- [cad-dress-up.md](cad-dress-up.md) — CAD dress-up depth: fillet + chamfer — contract (Fusion parity §4, slice 29) <!-- req:cad-dress-up-0001 -->
- [cad-export.md](cad-export.md) — CAD export breadth — contract (Fusion parity §1, slice 23) <!-- req:cad-export-0001 -->
- [cad-form.md](cad-form.md) — CAD form / T-spline sculpting — contract (Fusion parity §6, slice 33) <!-- req:cad-form-0001 -->
- [cad-history-depth.md](cad-history-depth.md) — CAD history depth — contract (Fusion parity §9, slice 34) <!-- req:cad-history-depth-0001 -->
- [cad-hole-thread.md](cad-hole-thread.md) — CAD hole + thread depth — contract (Fusion parity §4, slice 28) <!-- req:cad-hole-thread-0001 -->
- [cad-import.md](cad-import.md) — CAD import breadth — contract (Fusion parity §1, slice 22) <!-- req:cad-import-0001 -->
- [cad-patterns.md](cad-patterns.md) — CAD patterns & mirror depth — contract (Fusion parity §4, slice 30) <!-- req:cad-patterns-0001 -->
- [cad-sketch-dimensions.md](cad-sketch-dimensions.md) — CAD sketch dimensions + constraint glyphs — contract (Fusion parity §3, slice 27) <!-- req:cad-sketch-dimensions-0001 -->
- [cad-sketch-geometry.md](cad-sketch-geometry.md) — CAD sketch geometry — contract (Fusion parity §3, slice 25) <!-- req:cad-sketch-geometry-0001 -->
- [cad-sketch-planes.md](cad-sketch-planes.md) — CAD sketch planes, roles, text and projection — contract (Fusion parity §3, slice 26) <!-- req:cad-sketch-planes-0001 -->
- [cad-surface-depth.md](cad-surface-depth.md) — CAD surface depth (Fusion parity §5, slice 32) <!-- req:cad-surface-depth-0001 -->
- [cad-surfaces.md](cad-surfaces.md) — CAD surfaces: creation, boundary editing, depth & analysis — contract (Fusion parity §5, slice 32) <!-- req:cad-surfaces-0001 -->
- [cad-viewport-interaction.md](cad-viewport-interaction.md) — CAD viewport interaction depth — contract (Fusion parity §2 remainder + §1 close, slice 35) <!-- req:cad-viewport-interaction-0001 -->
- [cad-viewport.md](cad-viewport.md) — CAD viewport, navigation, selection — contract (Fusion parity §2, slice 24) <!-- req:cad-viewport-0001 -->
- [cad.md](cad.md) — CAD — panel requirements <!-- req:cad-0001 -->

### ci (1)

- [ci-up-to-date-branches.md](ci-up-to-date-branches.md) — CI up-to-date branches + easy rebasing <!-- req:ci-up-to-date-branches-0001 -->

### code (1)

- [code-quality.md](code-quality.md) — Code quality — current state + refactor queue <!-- req:code-quality-0001 -->

### commands (1)

- [commands-inventory.md](commands-inventory.md) — Native commands inventory <!-- req:commands-inventory-0001 -->

### commit (1)

- [commit-count-versioning.md](commit-count-versioning.md) — Commit-count versioning <!-- req:commit-count-versioning-0001 -->

### context (1)

- [context-bus.md](context-bus.md) — Plan + contract: context bus <!-- req:context-bus-0001 -->

### cordis (2)

- [cordis-plugin-system.md](cordis-plugin-system.md) — Cordis plugin system — plan <!-- req:cordis-plugin-system-0001 -->
- [cordis.md](cordis.md) — Cordis plugin system requirements — status: approved 2026-12-29; facade, generated index, scope state, drop-in loader and plugins UI implemented; kernel services and plugin extractions in progress

### cursors (1)

- [cursors-deeplinks-verification.md](cursors-deeplinks-verification.md) — Verification runbook: diagram cursors two-window + deep links installed-app <!-- req:cursors-deeplinks-verification-0001 -->

### custom (1)

- [custom-links.md](custom-links.md) — Custom links requirements — status: approved 2026-12-29 except signed share links deferred; link core, executor, web handler and native scheme implemented; copy-link affordances and live verification remain

### customization (1)

- [customization.md](customization.md) — Customisation requirements <!-- req:customization-0001 -->

### data (3)

- [data-folder.md](data-folder.md) — `.data/` folder and resource packs <!-- req:data-folder-0001 -->
- [data-server-api.md](data-server-api.md) — Data, server, and API requirements — status: implemented; database-foundations wiring is backlog
- [data.md](data.md) — Database requirements (`data`) <!-- req:data-0001 -->

### database (3)

- [database-contracts.md](database-contracts.md) — Plan + contract: database contracts (nodes, workspaces, RLS, JSONB, migrations, outbox, search, blobs) <!-- req:database-contracts-0001 -->
- [database-design.md](database-design.md) — Database design contract <!-- req:database-design-0001 -->
- [database.md](database.md) — DB programme — PostgreSQL + Drizzle checklist <!-- req:database-0001 -->

### declarative (1)

- [declarative-layout.md](declarative-layout.md) — Declarative layout JSON — plan & contract <!-- req:declarative-layout-0001 -->

### desktop (1)

- [desktop-tiling.md](desktop-tiling.md) — Desktop tiling + floating windows — plan & contract <!-- req:desktop-tiling-0001 -->

### document (35)

- [document-accessibility.md](document-accessibility.md) — Document requirements — Accessibility (§17) <!-- req:document-accessibility-0001 -->
- [document-arrange.md](document-arrange.md) — Document requirements — Layout > Arrange (§6) <!-- req:document-arrange-0001 -->
- [document-charts.md](document-charts.md) — Document requirements — Charts (Insert > Illustrations) <!-- req:document-charts-0001 -->
- [document-code-merge.md](document-code-merge.md) — Document requirements — Document + Code merge <!-- req:document-code-merge-0001 -->
- [document-collaboration.md](document-collaboration.md) — Document requirements — collaboration / co-authoring (§21) <!-- req:document-collaboration-0001 -->
- [document-content-controls.md](document-content-controls.md) — Document requirements — Content Controls (§11) <!-- req:document-content-controls-0001 -->
- [document-contract.md](document-contract.md) — Document contract <!-- req:document-contract-0001 -->
- [document-design.md](document-design.md) — Document requirements — Design tab (Word §5) <!-- req:document-design-0001 -->
- [document-dictate-editor.md](document-dictate-editor.md) — Document requirements — Dictate + Editor pane <!-- req:document-dictate-editor-0001 -->
- [document-draw.md](document-draw.md) — Document requirements — Draw (Word parity §4) <!-- req:document-draw-0001 -->
- [document-equations.md](document-equations.md) — Document requirements — Equations (§16) <!-- req:document-equations-0001 -->
- [document-fields.md](document-fields.md) — Document requirements — Fields (§11) <!-- req:document-fields-0001 -->
- [document-file-formats.md](document-file-formats.md) — Document requirements — file formats & round-trip fidelity (§22) <!-- req:document-file-formats-0001 -->
- [document-header-footer.md](document-header-footer.md) — Document requirements — Insert > Header & Footer <!-- req:document-header-footer-0001 -->
- [document-insert-pages.md](document-insert-pages.md) — Document requirements — Insert > Pages <!-- req:document-insert-pages-0001 -->
- [document-insert-pictures.md](document-insert-pictures.md) — Document requirements — Insert > Illustrations > Pictures (Word parity §3) <!-- req:document-insert-pictures-0001 -->
- [document-insert-tables.md](document-insert-tables.md) — Document requirements — Insert > Tables (Word parity §3) <!-- req:document-insert-tables-0001 -->
- [document-insert-text.md](document-insert-text.md) — Document requirements — Insert > Text <!-- req:document-insert-text-0001 -->
- [document-keyboard-shortcuts.md](document-keyboard-shortcuts.md) — Document requirements — keyboard shortcuts (Word parity §19) <!-- req:document-keyboard-shortcuts-0001 -->
- [document-layout.md](document-layout.md) — Document requirements — Layout tab (§6) <!-- req:document-layout-0001 -->
- [document-links.md](document-links.md) — Document requirements — Insert > Links (Word parity §3) <!-- req:document-links-0001 -->
- [document-lists.md](document-lists.md) — Document requirements — §15 Lists & Multilevel <!-- req:document-lists-0001 -->
- [document-macros.md](document-macros.md) — Document requirements — macros / VBA status (§20) <!-- req:document-macros-0001 -->
- [document-mailings.md](document-mailings.md) — Document requirements — §8 Mailings <!-- req:document-mailings-0001 -->
- [document-printing.md](document-printing.md) — Document requirements — Printing (§18) <!-- req:document-printing-0001 -->
- [document-references.md](document-references.md) — Document requirements — §7 References <!-- req:document-references-0001 -->
- [document-review.md](document-review.md) — Document requirements — Review (§9) <!-- req:document-review-0001 -->
- [document-sections.md](document-sections.md) — Document requirements — Sections, Headers & Footers (§12) <!-- req:document-sections-0001 -->
- [document-shapes-icons.md](document-shapes-icons.md) — Document requirements — Insert > Illustrations > Shapes & Icons (Word parity §3) <!-- req:document-shapes-icons-0001 -->
- [document-smartart.md](document-smartart.md) — Document requirements — SmartArt (Insert > Illustrations) <!-- req:document-smartart-0001 -->
- [document-style-sets.md](document-style-sets.md) — Document requirements — styles & style sets (§13) <!-- req:document-style-sets-0001 -->
- [document-symbols.md](document-symbols.md) — Document requirements — Insert > Symbols <!-- req:document-symbols-0001 -->
- [document-tables.md](document-tables.md) — Document requirements — Tables (§14) <!-- req:document-tables-0001 -->
- [document-view.md](document-view.md) — Document requirements — View (§10) <!-- req:document-view-0001 -->
- [document.md](document.md) — Document — Microsoft Word Parity Checklist <!-- req:document-0001 -->

### editor (1)

- [editor.md](editor.md) — Editor and search tabs (dynamic) — requirements <!-- req:editor-0001 -->

### files (1)

- [files.md](files.md) — Explorer requirements (`files`) <!-- req:files-0001 -->

### flow (1)

- [flow.md](flow.md) — Diagram requirements (`flow`) <!-- req:flow-0001 -->

### fusion360 (2)

- [fusion360-editor.md](fusion360-editor.md) — CAD editor (Fusion 360 parity) — umbrella contract <!-- req:fusion360-editor-0001 -->
- [fusion360.md](fusion360.md) — CAD — Autodesk Fusion 360 Parity Checklist <!-- req:fusion360-0001 -->

### game (2)

- [game-dev.md](game-dev.md) — Dockflow Game Development — Capability Plan <!-- req:game-dev-0001 -->
- [game.md](game.md) — Game Development — Godot + Unity + Unreal (workflow) Parity Checklist <!-- req:game-0001 -->

### git (1)

- [git.md](git.md) — Source Control requirements (`git`) <!-- req:git-0001 -->

### github (5)

- [github-client.md](github-client.md) — Plan + contract: GitHub client (full parity) <!-- req:github-client-0001 -->
- [github-codespaces-copilot.md](github-codespaces-copilot.md) — GitHub Codespaces + Copilot settings (Repository slice 26) <!-- req:github-codespaces-copilot-0001 -->
- [github-dependabot-fix.md](github-dependabot-fix.md) — Dependabot fix PR (Repository slice 44) <!-- req:github-dependabot-fix-0001 -->
- [github-without-gh-cli.md](github-without-gh-cli.md) — GitHub without the gh CLI — plan <!-- req:github-without-gh-cli-0001 -->
- [github.md](github.md) — GitHub — Full Client Parity Checklist <!-- req:github-0001 -->

### global (1)

- [global-toolbar.md](global-toolbar.md) — global toolbar <!-- req:global-toolbar-0001 -->

### golden (2)

- [golden-eval-runs.md](golden-eval-runs.md) — Golden eval runs <!-- req:golden-eval-runs-0001 -->
- [golden-tasks.md](golden-tasks.md) — Golden-task eval set <!-- req:golden-tasks-0001 -->

### gotchas (1)

- [gotchas.md](gotchas.md) — Gotchas <!-- req:gotchas-0001 -->

### host (1)

- [host-access.md](host-access.md) — Host access flag — contract <!-- req:host-access-0001 -->

### i18n (1)

- [i18n-help.md](i18n-help.md) — Internationalisation and help requirements — status: implemented for EN/CS/SK, installed language packs and in-app help; built-in pack folder migration remains

### icon (1)

- [icon-size-tokens.md](icon-size-tokens.md) — Icon size tokens <!-- req:icon-size-tokens-0001 -->

### illustrator (2)

- [illustrator-editor.md](illustrator-editor.md) — Plan + contract: Illustrator-parity vector editor panel <!-- req:illustrator-editor-0001 -->
- [illustrator.md](illustrator.md) — Illustrator — Adobe Illustrator Parity Checklist <!-- req:illustrator-0001 -->

### image (4)

- [image-detail-verification.md](image-detail-verification.md) — Image additional detail verification (§41, slice 26) <!-- req:image-detail-verification-0001 -->
- [image-filter-verification.md](image-filter-verification.md) — Image filter-by-filter verification (§35, slice 20) <!-- req:image-filter-verification-0001 -->
- [image-raw-verification.md](image-raw-verification.md) — Image Camera Raw panel-by-panel verification (§36, slice 21) <!-- req:image-raw-verification-0001 -->
- [image.md](image.md) — Image requirements — status: partial

### import (1)

- [import-migrate.md](import-migrate.md) — Import / migrate (UX §1) <!-- req:import-migrate-0001 -->

### improvements (1)

- [improvements.md](improvements.md) — Improvements — current candidates <!-- req:improvements-0001 -->

### keychain (1)

- [keychain.md](keychain.md) — Keychain requirements (`keychain`) <!-- req:keychain-0001 -->

### kicad (12)

- [kicad-board-canvas.md](kicad-board-canvas.md) — KiCad PCB canvas & navigation (slice 44) <!-- req:kicad-board-canvas-0001 -->
- [kicad-board-navigation.md](kicad-board-navigation.md) — KiCad board navigation, inspect, measure, find (slice 40) <!-- req:kicad-board-navigation-0001 -->
- [kicad-board-setup.md](kicad-board-setup.md) — KiCad board setup completion (slice 33) <!-- req:kicad-board-setup-0001 -->
- [kicad-board-sync.md](kicad-board-sync.md) — KiCad board synchronisation (slice 31) <!-- req:kicad-board-sync-0001 -->
- [kicad-custom-rules.md](kicad-custom-rules.md) — KiCad custom design rules (`.kicad_dru`) — slice 35 contract <!-- req:kicad-custom-rules-0001 -->
- [kicad-design-rule-settings.md](kicad-design-rule-settings.md) — KiCad design-rule settings depth — slice 36 contract <!-- req:kicad-design-rule-settings-0001 -->
- [kicad-editor.md](kicad-editor.md) — Plan + contract: KiCad-parity PCB designer panel <!-- req:kicad-editor-0001 -->
- [kicad-placement-depth.md](kicad-placement-depth.md) — KiCad placement depth — slice 37 contract <!-- req:kicad-placement-depth-0001 -->
- [kicad-schematic-clipboard.md](kicad-schematic-clipboard.md) — KiCad schematic clipboard + drag-keep-connections (slice 43) <!-- req:kicad-schematic-clipboard-0001 -->
- [kicad-schematic-editor.md](kicad-schematic-editor.md) — KiCad schematic editor depth (slice 26) <!-- req:kicad-schematic-editor-0001 -->
- [kicad-view3d-models.md](kicad-view3d-models.md) — KiCad 3D viewer models & presentation (slice 41, parity §6) <!-- req:kicad-view3d-models-0001 -->
- [kicad.md](kicad.md) — KiCad — PCB Designer Parity Checklist <!-- req:kicad-0001 -->

### language (1)

- [language-pack-format.md](language-pack-format.md) — Language packs — VS Code format, extended <!-- req:language-pack-format-0001 -->

### layout (2)

- [layout-edit-everything.md](layout-edit-everything.md) — Layout edit mode: everything editable <!-- req:layout-edit-everything-0001 -->
- [layout.md](layout.md) — Layout editor — Settings app view requirements <!-- req:layout-0001 -->

### live (1)

- [live-work.md](live-work.md) — Live work <!-- req:live-work-0001 -->

### login (1)

- [login-2fa.md](login-2fa.md) — Login flow polish + two-factor authentication <!-- req:login-2fa-0001 -->

### lsp (1)

- [lsp.md](lsp.md) — LSP requirements — status: implemented (slices 0-5), remainder excluded for step 3

### mcp (1)

- [mcp-app-api.md](mcp-app-api.md) — Plan + contract: Dockflow MCP server (entire app API as MCP) <!-- req:mcp-app-api-0001 -->

### motion (1)

- [motion-and-focus.md](motion-and-focus.md) — Motion, micro-interactions and keyboard focus — requirements <!-- req:motion-and-focus-0001 -->

### multipackage (2)

- [multipackage-workspace.md](multipackage-workspace.md) — Multipackage workspace — plan <!-- req:multipackage-workspace-0001 -->
- [multipackage.md](multipackage.md) — Multipackage workspace requirements — status: approved 2026-12-29; skeleton, lib, server, client packages and six plugin extractions landed; remaining plugins and resourcepacks migration in progress

### music (22)

- [music-accessibility.md](music-accessibility.md) — Music accessibility & input (slice 24) <!-- req:music-accessibility-0001 -->
- [music-acquisition.md](music-acquisition.md) — Music acquisition depth (slice 45) <!-- req:music-acquisition-0001 -->
- [music-app.md](music-app.md) — Music app — umbrella contract (Spotify + Apple Music parity, personal files) <!-- req:music-app-0001 -->
- [music-browsing-depth.md](music-browsing-depth.md) — Music browsing depth (slice 36) <!-- req:music-browsing-depth-0001 -->
- [music-catalogue-depth.md](music-catalogue-depth.md) — Music catalogue depth — Discogs, artist/album pages, wishlist (slice 35) <!-- req:music-catalogue-depth-0001 -->
- [music-dynamic-mixes.md](music-dynamic-mixes.md) — Music dynamic mixes (slice 38) <!-- req:music-dynamic-mixes-0001 -->
- [music-formats.md](music-formats.md) — Music formats & codecs (slice 28) <!-- req:music-formats-0001 -->
- [music-library-health.md](music-library-health.md) — Music library health (slice 30) <!-- req:music-library-health-0001 -->
- [music-library-sources.md](music-library-sources.md) — Music library sources & ingestion (slice 39) <!-- req:music-library-sources-0001 -->
- [music-lyrics-depth.md](music-lyrics-depth.md) — Music lyrics depth (slice 40) <!-- req:music-lyrics-depth-0001 -->
- [music-mcp-automation.md](music-mcp-automation.md) — Music MCP & automation (slice 23) <!-- req:music-mcp-automation-0001 -->
- [music-metadata-depth.md](music-metadata-depth.md) — Music metadata & artwork depth (slice 29) <!-- req:music-metadata-depth-0001 -->
- [music-performance.md](music-performance.md) — Music performance & scale (slice 25) <!-- req:music-performance-0001 -->
- [music-playback-engine.md](music-playback-engine.md) — Music playback engine depth (slice 32) <!-- req:music-playback-engine-0001 -->
- [music-playlist-depth.md](music-playlist-depth.md) — Music playlist depth (slice 37) <!-- req:music-playlist-depth-0001 -->
- [music-podcast-depth.md](music-podcast-depth.md) — Music podcast & audiobook depth (slice 41) <!-- req:music-podcast-depth-0001 -->
- [music-privacy.md](music-privacy.md) — Music privacy, safety & legal (slice 26) <!-- req:music-privacy-0001 -->
- [music-remote-sources.md](music-remote-sources.md) — Music free & legal remote sources (slice 33) <!-- req:music-remote-sources-0001 -->
- [music-residency-depth.md](music-residency-depth.md) — Music library residency depth — client-device sources (slice 44) <!-- req:music-residency-depth-0001 -->
- [music-residency.md](music-residency.md) — Music library residency — locations model (slice 34) <!-- req:music-residency-0001 -->
- [music-settings-depth.md](music-settings-depth.md) — Music settings depth (slice 27) <!-- req:music-settings-depth-0001 -->
- [music.md](music.md) — Music — Spotify + Apple Music Parity (and more) Checklist <!-- req:music-0001 -->

### native (1)

- [native-updates.md](native-updates.md) — Native shell and updates requirements — status: implemented for the Tauri shell, releases and signed host update manifests; in-app host update apply planned

### oauth (1)

- [oauth-grants.md](oauth-grants.md) — OAuth grants for MCP/API access — status: implemented

### one (1)

- [one-shell-sidebar.md](one-shell-sidebar.md) — One shell sidebar <!-- req:one-shell-sidebar-0001 -->

### parity (1)

- [parity-status.md](parity-status.md) — Parity status inventories <!-- req:parity-status-0001 -->

### passkeys (1)

- [passkeys.md](passkeys.md) — Passkey support (WebAuthn) <!-- req:passkeys-0001 -->

### photoshop (2)

- [photoshop-editor.md](photoshop-editor.md) — Photoshop-Parity Raster Image Editor — Plan + Contract <!-- req:photoshop-editor-0001 -->
- [photoshop.md](photoshop.md) — Image Editor — Adobe Photoshop Parity Checklist <!-- req:photoshop-0001 -->

### plans (1)

- [plans-coverage.md](plans-coverage.md) — Plans to requirements coverage <!-- req:plans-coverage-0001 -->

### problems (1)

- [problems.md](problems.md) — Problems requirements — status: implemented

### project (1)

- [project-management.md](project-management.md) — Project Management — Jira + Linear + Asana + ClickUp + MS Project Parity Checklist <!-- req:project-management-0001 -->

### quality (1)

- [quality-ci.md](quality-ci.md) — Quality and CI requirements — status: implemented

### release (1)

- [release-assets.md](release-assets.md) — Release assets — requirements <!-- req:release-assets-0001 -->

### remote (4)

- [remote-host-shell.md](remote-host-shell.md) — Remote host-shell <!-- req:remote-host-shell-0001 -->
- [remote-server-login.md](remote-server-login.md) — Remote server login — plan & contract <!-- req:remote-server-login-0001 -->
- [remote-tailscale.md](remote-tailscale.md) — Remote — Tailscale client + SSH hosts, one tab <!-- req:remote-tailscale-0001 -->
- [remote.md](remote.md) — Remote requirements — status: partial

### repo (1)

- [repo-selector.md](repo-selector.md) — Repo selector — requirements <!-- req:repo-selector-0001 -->

### security (1)

- [security.md](security.md) — Security requirements — status: implemented; companion browser extension is later direction

### server (1)

- [server-processing-phase-1.md](server-processing-phase-1.md) — Server processing — phase 1: PDF + Typst serialization <!-- req:server-processing-phase-1-0001 -->

### service (1)

- [service-keys.md](service-keys.md) — Per-user service keys in Keychain — contract <!-- req:service-keys-0001 -->

### settings (5)

- [settings-cleanup.md](settings-cleanup.md) — Settings cleanup — contract <!-- req:settings-cleanup-0001 -->
- [settings-inventory.md](settings-inventory.md) — Settings inventory <!-- req:settings-inventory-0001 -->
- [settings-per-profile.md](settings-per-profile.md) — Settings per profile <!-- req:settings-per-profile-0001 -->
- [settings-theme.md](settings-theme.md) — Settings and theme requirements — status: implemented, with profile folder mirroring partial
- [settings.md](settings.md) — Preferences (settings) — panel requirements <!-- req:settings-0001 -->

### setup (2)

- [setup-panel-redesign.md](setup-panel-redesign.md) — Setup modal + panel menu redesign <!-- req:setup-panel-redesign-0001 -->
- [setup-state.md](setup-state.md) — Setup state + sync status (IMPROVEMENTS P0 #1, #2 element) <!-- req:setup-state-0001 -->

### sheet (23)

- [sheet-app.md](sheet-app.md) — Sheet app — contract <!-- req:sheet-app-0001 -->
- [sheet-audit.md](sheet-audit.md) — Sheet requirements — Formulas > Formula Auditing <!-- req:sheet-audit-0001 -->
- [sheet-calculation.md](sheet-calculation.md) — Sheet requirements — Formulas > Calculation <!-- req:sheet-calculation-0001 -->
- [sheet-cell-styles.md](sheet-cell-styles.md) — Sheet requirements — Home Styles: cell styles core <!-- req:sheet-cell-styles-0001 -->
- [sheet-charts.md](sheet-charts.md) — Sheet requirements — Insert > Charts core <!-- req:sheet-charts-0001 -->
- [sheet-clipboard.md](sheet-clipboard.md) — Sheet requirements — Home Clipboard, Fill, AutoSum <!-- req:sheet-clipboard-0001 -->
- [sheet-find-replace.md](sheet-find-replace.md) — Sheet requirements — Find & Replace, Go To, Go To Special <!-- req:sheet-find-replace-0001 -->
- [sheet-forecast.md](sheet-forecast.md) — Sheet requirements — Data > Forecast <!-- req:sheet-forecast-0001 -->
- [sheet-format.md](sheet-format.md) — Sheet requirements — Home Font, Alignment, Number formatting <!-- req:sheet-format-0001 -->
- [sheet-functions.md](sheet-functions.md) — Sheet requirements — Function library breadth + Insert Function <!-- req:sheet-functions-0001 -->
- [sheet-links-symbols.md](sheet-links-symbols.md) — Sheet requirements — Insert > Links & Symbols <!-- req:sheet-links-symbols-0001 -->
- [sheet-outline.md](sheet-outline.md) — Sheet requirements — Data > Outline & Subtotal <!-- req:sheet-outline-0001 -->
- [sheet-page-setup.md](sheet-page-setup.md) — Sheet requirements — Page Layout > Page Setup & Scale to Fit <!-- req:sheet-page-setup-0001 -->
- [sheet-review.md](sheet-review.md) — Sheet requirements — Review: Comments, Notes, Statistics, Accessibility <!-- req:sheet-review-0001 -->
- [sheet-sort-filter.md](sheet-sort-filter.md) — Sheet requirements — Sort & Filter, Data Tools core <!-- req:sheet-sort-filter-0001 -->
- [sheet-structure.md](sheet-structure.md) — Sheet requirements — Cells structural operations <!-- req:sheet-structure-0001 -->
- [sheet-styles.md](sheet-styles.md) — Sheet requirements — Home Styles (cell styles + table styles) <!-- req:sheet-styles-0001 -->
- [sheet-tables.md](sheet-tables.md) — Sheet requirements — Insert > Tables (bound Table objects) <!-- req:sheet-tables-0001 -->
- [sheet-themes.md](sheet-themes.md) — Sheet requirements — Page Layout > Themes <!-- req:sheet-themes-0001 -->
- [sheet-view.md](sheet-view.md) — Sheet requirements — View: Workbook Views, Show, Zoom, Window <!-- req:sheet-view-0001 -->
- [sheet-what-if.md](sheet-what-if.md) — Sheet requirements — Data Tools: What-If, Consolidate, Flash Fill <!-- req:sheet-what-if-0001 -->
- [sheet-workbook-file.md](sheet-workbook-file.md) — Sheet requirements — workbook file / Backstage core <!-- req:sheet-workbook-file-0001 -->
- [sheet.md](sheet.md) — Sheet — Excel Parity Checklist <!-- req:sheet-0001 -->

### shell (1)

- [shell.md](shell.md) — Shell requirements — status: implemented

### slide (6)

- [slide-app.md](slide-app.md) — Plan + contract: Slide app (PowerPoint parity) <!-- req:slide-app-0001 -->
- [slide-record.md](slide-record.md) — Slide Record (§9, slice 19) <!-- req:slide-record-0001 -->
- [slide-review.md](slide-review.md) — Slide Review (§10, slice 20) <!-- req:slide-review-0001 -->
- [slide-show.md](slide-show.md) — Slide §8 Slide Show (slice 18) <!-- req:slide-show-0001 -->
- [slide-transitions.md](slide-transitions.md) — Slide §6 Transitions (slice 16) <!-- req:slide-transitions-0001 -->
- [slide.md](slide.md) — Slide — PowerPoint Parity Checklist <!-- req:slide-0001 -->

### ssh (1)

- [ssh-hosts.md](ssh-hosts.md) — SSH hosts — plan & contract <!-- req:ssh-hosts-0001 -->

### streaming (1)

- [streaming-caps.md](streaming-caps.md) — streaming caps, one SSRF guard, redirect credential policy <!-- req:streaming-caps-0001 -->

### styling (9)

- [styling-engine.md](styling-engine.md) — Styling engine — interface inventory + shared parameter checklist <!-- req:styling-engine-0001 -->
- [styling-geometry-probe.md](styling-geometry-probe.md) — Styling slice: live geometry probe (§X authoring + §Y assertions) <!-- req:styling-geometry-probe-0001 -->
- [styling-icon-pack.md](styling-icon-pack.md) — Styling §F — icon pack format + import <!-- req:styling-icon-pack-0001 -->
- [styling-layer-diff.md](styling-layer-diff.md) — Styling §W — layer diff view + profile export completeness <!-- req:styling-layer-diff-0001 -->
- [styling-minimize-effect.md](styling-minimize-effect.md) — Styling §H/§N — window minimize effect + minimise into icon <!-- req:styling-minimize-effect-0001 -->
- [styling-profile-inheritance.md](styling-profile-inheritance.md) — Styling §W — profile inheritance + per-profile keybindings layer <!-- req:styling-profile-inheritance-0001 -->
- [styling-ratchet-gate.md](styling-ratchet-gate.md) — Styling DRY audit E — typography / spacing / iconography + enforcement <!-- req:styling-ratchet-gate-0001 -->
- [styling-structured-editors.md](styling-structured-editors.md) — Styling: structured theme-var editors + where-used <!-- req:styling-structured-editors-0001 -->
- [styling-theme-import.md](styling-theme-import.md) — Styling: import macOS / Windows / VS Code theme files (§X) <!-- req:styling-theme-import-0001 -->

### terminal (1)

- [terminal.md](terminal.md) — Terminal requirements — status: implemented

### test (1)

- [test-floor.md](test-floor.md) — Test floor — requirements <!-- req:test-floor-0001 -->

### trpc (1)

- [trpc-inventory.md](trpc-inventory.md) — tRPC inventory <!-- req:trpc-inventory-0001 -->

### typed (1)

- [typed-trpc-boundaries.md](typed-trpc-boundaries.md) — Typed tRPC boundaries — requirements <!-- req:typed-trpc-boundaries-0001 -->

### update (1)

- [update-and-version-switching.md](update-and-version-switching.md) — Host update + version switching — plan <!-- req:update-and-version-switching-0001 -->

### uuidv7 (1)

- [uuidv7-serial-migration.md](uuidv7-serial-migration.md) — Serial PK → UUIDv7 migration (issue #305) <!-- req:uuidv7-serial-migration-0001 -->

### ux (13)

- [ux-p0-phase1.md](ux-p0-phase1.md) — UX P0 phase 1 — plan + contract <!-- req:ux-p0-phase1-0001 -->
- [ux-phase12.md](ux-phase12.md) — UX phase 12 — Empty-workspace launchpad <!-- req:ux-phase12-0001 -->
- [ux-phase14.md](ux-phase14.md) — UX phase 14 — profile picker during onboarding <!-- req:ux-phase14-0001 -->
- [ux-phase17.md](ux-phase17.md) — UX phase 17 — first-use coach marks <!-- req:ux-phase17-0001 -->
- [ux-phase23.md](ux-phase23.md) — UX phase 23 — notification preferences and quiet hours <!-- req:ux-phase23-0001 -->
- [ux-phase24.md](ux-phase24.md) — UX phase 24 — opt-in sound design <!-- req:ux-phase24-0001 -->
- [ux-phase25.md](ux-phase25.md) — UX phase 25 — opt-in OS notifications <!-- req:ux-phase25-0001 -->
- [ux-phase27.md](ux-phase27.md) — UX phase 27 — chat drafts survive reload, panel close and switching <!-- req:ux-phase27-0001 -->
- [ux-phase29.md](ux-phase29.md) — UX phase 29 — input attributes by field kind <!-- req:ux-phase29-0001 -->
- [ux-phase33.md](ux-phase33.md) — UX phase 33 — smart defaults from context <!-- req:ux-phase33-0001 -->
- [ux-phase5.md](ux-phase5.md) — UX programme phase 5 — motion honoured everywhere <!-- req:ux-phase5-0001 -->
- [ux-phase9.md](ux-phase9.md) — UX phase 9 — dangerous settings confirm on enable <!-- req:ux-phase9-0001 -->
- [ux.md](ux.md) — Dockflow — Production-Grade UX Programme <!-- req:ux-0001 -->

### video (6)

- [video-cast-dlna.md](video-cast-dlna.md) — Video UPnP/DLNA, Cast & Renderers (slice 20, §24) <!-- req:video-cast-dlna-0001 -->
- [video-disc-navigation.md](video-disc-navigation.md) — Video slice 22 — Disc Navigation Depth (§22 remainder) <!-- req:video-disc-navigation-0001 -->
- [video-extensions-control.md](video-extensions-control.md) — Video slice 21 — Extensions, Scripting & Control Interfaces (§25) <!-- req:video-extensions-control-0001 -->
- [video-player.md](video-player.md) — Video player — umbrella contract (VLC parity) <!-- req:video-player-0001 -->
- [video-sout-watch.md](video-sout-watch.md) — Video stream output + watch together (slice 19, §21/§20/§32) <!-- req:video-sout-watch-0001 -->
- [video.md](video.md) — Video Player — VLC Parity Checklist (and more) <!-- req:video-0001 -->

### vscode (18)

- [vscode-color-keys.md](vscode-color-keys.md) — VS Code theme colour keys (§29 batch) <!-- req:vscode-color-keys-0001 -->
- [vscode-commands-batch3.md](vscode-commands-batch3.md) — VS Code commands batch 3 (parity §30) <!-- req:vscode-commands-batch3-0001 -->
- [vscode-commands-batch4.md](vscode-commands-batch4.md) — VS Code commands batch 4 (parity §30) <!-- req:vscode-commands-batch4-0001 -->
- [vscode-format-extended.md](vscode-format-extended.md) — VS Code format, extended — icons, settings, profiles <!-- req:vscode-format-extended-0001 -->
- [vscode-keybindings-json.md](vscode-keybindings-json.md) — VS Code slice 9 remainder — keybindings.json schema + editor <!-- req:vscode-keybindings-json-0001 -->
- [vscode-panel-preferred-themes.md](vscode-panel-preferred-themes.md) — VS Code panel alignment + preferred colour themes (slice 9 long tail 8) <!-- req:vscode-panel-preferred-themes-0001 -->
- [vscode-profile.md](vscode-profile.md) — VS Code profile — exact-match plan + contract <!-- req:vscode-profile-0001 -->
- [vscode-settings-batch2.md](vscode-settings-batch2.md) — VS Code parity — settings batch 2 (§28) <!-- req:vscode-settings-batch2-0001 -->
- [vscode-settings-batch3.md](vscode-settings-batch3.md) — VS Code parity — settings batch 3 (§28) <!-- req:vscode-settings-batch3-0001 -->
- [vscode-settings-batch4.md](vscode-settings-batch4.md) — VS Code parity — settings batch 4 (§28) <!-- req:vscode-settings-batch4-0001 -->
- [vscode-settings-batch5.md](vscode-settings-batch5.md) — VS Code parity next21 — settings batch 5 (§28) + colour batch 6 (§29) <!-- req:vscode-settings-batch5-0001 -->
- [vscode-terminal-profiles.md](vscode-terminal-profiles.md) — VS Code terminal profiles & shell integration (slice 9 remainder) <!-- req:vscode-terminal-profiles-0001 -->
- [vscode-theme-format.md](vscode-theme-format.md) — VS Code theme format as Dockflow's theme format, extended <!-- req:vscode-theme-format-0001 -->
- [vscode-when-clauses.md](vscode-when-clauses.md) — VS Code slice 9 remainder — when-clause keybindings <!-- req:vscode-when-clauses-0001 -->
- [vscode-workbench-behaviour.md](vscode-workbench-behaviour.md) — VS Code workbench behaviour settings (slice 9 long tail 6) <!-- req:vscode-workbench-behaviour-0001 -->
- [vscode-workbench-chrome-2.md](vscode-workbench-chrome-2.md) — VS Code workbench chrome settings (slice 9 long tail 7) <!-- req:vscode-workbench-chrome-2-0001 -->
- [vscode-workbench-chrome.md](vscode-workbench-chrome.md) — VS Code workbench chrome & tree settings (slice 9 long tail 5) <!-- req:vscode-workbench-chrome-0001 -->
- [vscode.md](vscode.md) — VS Code — Full Parity Checklist <!-- req:vscode-0001 -->

### yaml (2)

- [yaml-swap.md](yaml-swap.md) — YAML swap (Decision: "swap all the json files to yaml") <!-- req:yaml-swap-0001 -->
- [yaml.md](yaml.md) — YAML data format requirements — status: implemented for Dockflow-owned config/data; tool-mandated JSON remains

<!-- generated-index:end -->
