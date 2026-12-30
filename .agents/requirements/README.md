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
- [Autonomy](autonomy.md)
- [Cordis plugin system](cordis.md)
- [Multipackage workspace](multipackage.md)
- [Custom links](custom-links.md)
- [YAML data format](yaml.md)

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

## Sheet module requirements

Implemented Sheet module contracts code links to, beside the
[Sheet parity checklist](sheet.md) that carries parity state and
open clauses: [sheet-audit](sheet-audit.md), [sheet-calculation](sheet-calculation.md), [sheet-cell-styles](sheet-cell-styles.md), [sheet-charts](sheet-charts.md), [sheet-clipboard](sheet-clipboard.md), [sheet-find-replace](sheet-find-replace.md), [sheet-forecast](sheet-forecast.md), [sheet-format](sheet-format.md), [sheet-functions](sheet-functions.md), [sheet-links-symbols](sheet-links-symbols.md), [sheet-outline](sheet-outline.md), [sheet-page-setup](sheet-page-setup.md), [sheet-review](sheet-review.md), [sheet-sort-filter](sheet-sort-filter.md), [sheet-structure](sheet-structure.md), [sheet-styles](sheet-styles.md), [sheet-tables](sheet-tables.md), [sheet-themes](sheet-themes.md), [sheet-view](sheet-view.md), [sheet-what-if](sheet-what-if.md), [sheet-workbook-file](sheet-workbook-file.md).

## Document module requirements

Implemented Document module contracts code links to, beside the
[Document parity checklist](document.md) that carries parity state
and open clauses: [document-accessibility](document-accessibility.md), [document-arrange](document-arrange.md), [document-charts](document-charts.md), [document-code-merge](document-code-merge.md), [document-collaboration](document-collaboration.md), [document-content-controls](document-content-controls.md), [document-design](document-design.md), [document-dictate-editor](document-dictate-editor.md), [document-draw](document-draw.md), [document-equations](document-equations.md), [document-fields](document-fields.md), [document-file-formats](document-file-formats.md), [document-header-footer](document-header-footer.md), [document-insert-pages](document-insert-pages.md), [document-insert-pictures](document-insert-pictures.md), [document-insert-tables](document-insert-tables.md), [document-insert-text](document-insert-text.md), [document-keyboard-shortcuts](document-keyboard-shortcuts.md), [document-layout](document-layout.md), [document-links](document-links.md), [document-lists](document-lists.md), [document-macros](document-macros.md), [document-mailings](document-mailings.md), [document-printing](document-printing.md), [document-references](document-references.md), [document-review](document-review.md), [document-sections](document-sections.md), [document-shapes-icons](document-shapes-icons.md), [document-smartart](document-smartart.md), [document-style-sets](document-style-sets.md), [document-symbols](document-symbols.md), [document-tables](document-tables.md), [document-view](document-view.md).

## Module requirements

Implemented module contracts code links to, beside the owning
checklist that carries parity state and open clauses: [async-ownership](async-ownership.md), [blender-geometry-nodes](blender-geometry-nodes.md), [blender-particles](blender-particles.md), [blender-physics](blender-physics.md), [browser-keychain-trust-boundary](browser-keychain-trust-boundary.md), [cad-export](cad-export.md), [cad-import](cad-import.md), [cad-sketch-dimensions](cad-sketch-dimensions.md), [cad-sketch-geometry](cad-sketch-geometry.md), [cad-sketch-planes](cad-sketch-planes.md), [cad-viewport](cad-viewport.md), [global-toolbar](global-toolbar.md), [kicad-custom-rules](kicad-custom-rules.md), [kicad-design-rule-settings](kicad-design-rule-settings.md), [kicad-placement-depth](kicad-placement-depth.md), [layout-edit-everything](layout-edit-everything.md), [login-2fa](login-2fa.md), [motion-and-focus](motion-and-focus.md), [music-accessibility](music-accessibility.md), [music-acquisition](music-acquisition.md), [music-app](music-app.md), [music-browsing-depth](music-browsing-depth.md), [music-catalogue-depth](music-catalogue-depth.md), [music-dynamic-mixes](music-dynamic-mixes.md), [music-formats](music-formats.md), [music-library-health](music-library-health.md), [music-library-sources](music-library-sources.md), [music-lyrics-depth](music-lyrics-depth.md), [music-mcp-automation](music-mcp-automation.md), [music-metadata-depth](music-metadata-depth.md), [music-performance](music-performance.md), [music-playback-engine](music-playback-engine.md), [music-playlist-depth](music-playlist-depth.md), [music-podcast-depth](music-podcast-depth.md), [music-privacy](music-privacy.md), [music-remote-sources](music-remote-sources.md), [music-residency](music-residency.md), [music-residency-depth](music-residency-depth.md), [music-settings-depth](music-settings-depth.md), [passkeys](passkeys.md), [release-assets](release-assets.md), [repo-selector](repo-selector.md), [server-processing-phase-1](server-processing-phase-1.md), [service-keys](service-keys.md), [setup-state](setup-state.md), [slide-show](slide-show.md), [slide-transitions](slide-transitions.md), [streaming-caps](streaming-caps.md), [styling-geometry-probe](styling-geometry-probe.md), [styling-minimize-effect](styling-minimize-effect.md), [styling-structured-editors](styling-structured-editors.md), [test-floor](test-floor.md), [typed-trpc-boundaries](typed-trpc-boundaries.md), [video-cast-dlna](video-cast-dlna.md), [video-disc-navigation](video-disc-navigation.md), [video-extensions-control](video-extensions-control.md), [video-player](video-player.md), [video-sout-watch](video-sout-watch.md).
