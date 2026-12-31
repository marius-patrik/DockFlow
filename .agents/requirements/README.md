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

Future work is a plan in `.agents/plans/`, linked from the owning <!-- req:readme-0003 -->
requirements file. A contract is either a plan (future) or requirements
(implemented); there is no contracts directory. Product status lives in
`.agents/PRD.md`, the work list in GitHub issues, and architecture
decisions in `.agents/decisions/`.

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
- [Preferences](settings.md) <!-- req:readme-0029 -->
- [Layout editor](layout.md) <!-- req:readme-0030 -->
- [Appearance](appearance.md) <!-- req:readme-0031 -->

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

## Sheet module requirements <!-- req:readme-0060 -->

Implemented Sheet module contracts code links to, beside the <!-- req:readme-0061 -->
[Sheet parity checklist](sheet.md) that carries parity state and
open clauses: [sheet-audit](sheet-audit.md), [sheet-calculation](sheet-calculation.md), [sheet-cell-styles](sheet-cell-styles.md), [sheet-charts](sheet-charts.md), [sheet-clipboard](sheet-clipboard.md), [sheet-find-replace](sheet-find-replace.md), [sheet-forecast](sheet-forecast.md), [sheet-format](sheet-format.md), [sheet-functions](sheet-functions.md), [sheet-links-symbols](sheet-links-symbols.md), [sheet-outline](sheet-outline.md), [sheet-page-setup](sheet-page-setup.md), [sheet-review](sheet-review.md), [sheet-sort-filter](sheet-sort-filter.md), [sheet-structure](sheet-structure.md), [sheet-styles](sheet-styles.md), [sheet-tables](sheet-tables.md), [sheet-themes](sheet-themes.md), [sheet-view](sheet-view.md), [sheet-what-if](sheet-what-if.md), [sheet-workbook-file](sheet-workbook-file.md).

## Document module requirements <!-- req:readme-0062 -->

Implemented Document module contracts code links to, beside the <!-- req:readme-0063 -->
[Document parity checklist](document.md) that carries parity state
and open clauses: [document-accessibility](document-accessibility.md), [document-arrange](document-arrange.md), [document-charts](document-charts.md), [document-code-merge](document-code-merge.md), [document-collaboration](document-collaboration.md), [document-content-controls](document-content-controls.md), [document-design](document-design.md), [document-dictate-editor](document-dictate-editor.md), [document-draw](document-draw.md), [document-equations](document-equations.md), [document-fields](document-fields.md), [document-file-formats](document-file-formats.md), [document-header-footer](document-header-footer.md), [document-insert-pages](document-insert-pages.md), [document-insert-pictures](document-insert-pictures.md), [document-insert-tables](document-insert-tables.md), [document-insert-text](document-insert-text.md), [document-keyboard-shortcuts](document-keyboard-shortcuts.md), [document-layout](document-layout.md), [document-links](document-links.md), [document-lists](document-lists.md), [document-macros](document-macros.md), [document-mailings](document-mailings.md), [document-printing](document-printing.md), [document-references](document-references.md), [document-review](document-review.md), [document-sections](document-sections.md), [document-shapes-icons](document-shapes-icons.md), [document-smartart](document-smartart.md), [document-style-sets](document-style-sets.md), [document-symbols](document-symbols.md), [document-tables](document-tables.md), [document-view](document-view.md).

## Module requirements <!-- req:readme-0064 -->

Implemented module contracts code links to, beside the owning <!-- req:readme-0065 -->
checklist that carries parity state and open clauses: [async-ownership](async-ownership.md), [blender-geometry-nodes](blender-geometry-nodes.md), [blender-particles](blender-particles.md), [blender-physics](blender-physics.md), [browser-keychain-trust-boundary](browser-keychain-trust-boundary.md), [cad-export](cad-export.md), [cad-import](cad-import.md), [cad-sketch-dimensions](cad-sketch-dimensions.md), [cad-sketch-geometry](cad-sketch-geometry.md), [cad-sketch-planes](cad-sketch-planes.md), [cad-viewport](cad-viewport.md), [global-toolbar](global-toolbar.md), [image-detail-verification](image-detail-verification.md), [image-filter-verification](image-filter-verification.md), [image-raw-verification](image-raw-verification.md), [kicad-board-canvas](kicad-board-canvas.md), [kicad-board-navigation](kicad-board-navigation.md), [kicad-board-setup](kicad-board-setup.md), [kicad-board-sync](kicad-board-sync.md), [kicad-custom-rules](kicad-custom-rules.md), [kicad-design-rule-settings](kicad-design-rule-settings.md), [kicad-placement-depth](kicad-placement-depth.md), [kicad-schematic-clipboard](kicad-schematic-clipboard.md), [kicad-schematic-editor](kicad-schematic-editor.md), [kicad-view3d-models](kicad-view3d-models.md), [layout-edit-everything](layout-edit-everything.md), [login-2fa](login-2fa.md), [motion-and-focus](motion-and-focus.md), [music-accessibility](music-accessibility.md), [music-acquisition](music-acquisition.md), [music-app](music-app.md), [music-browsing-depth](music-browsing-depth.md), [music-catalogue-depth](music-catalogue-depth.md), [music-dynamic-mixes](music-dynamic-mixes.md), [music-formats](music-formats.md), [music-library-health](music-library-health.md), [music-library-sources](music-library-sources.md), [music-lyrics-depth](music-lyrics-depth.md), [music-mcp-automation](music-mcp-automation.md), [music-metadata-depth](music-metadata-depth.md), [music-performance](music-performance.md), [music-playback-engine](music-playback-engine.md), [music-playlist-depth](music-playlist-depth.md), [music-podcast-depth](music-podcast-depth.md), [music-privacy](music-privacy.md), [music-remote-sources](music-remote-sources.md), [music-residency](music-residency.md), [music-residency-depth](music-residency-depth.md), [music-settings-depth](music-settings-depth.md), [passkeys](passkeys.md), [release-assets](release-assets.md), [repo-selector](repo-selector.md), [server-processing-phase-1](server-processing-phase-1.md), [service-keys](service-keys.md), [setup-state](setup-state.md), [slide-record](slide-record.md), [slide-review](slide-review.md), [slide-show](slide-show.md), [slide-transitions](slide-transitions.md), [streaming-caps](streaming-caps.md), [styling-geometry-probe](styling-geometry-probe.md), [styling-minimize-effect](styling-minimize-effect.md), [styling-structured-editors](styling-structured-editors.md), [test-floor](test-floor.md), [typed-trpc-boundaries](typed-trpc-boundaries.md), [video-cast-dlna](video-cast-dlna.md), [video-disc-navigation](video-disc-navigation.md), [video-extensions-control](video-extensions-control.md), [video-player](video-player.md), [video-sout-watch](video-sout-watch.md).
