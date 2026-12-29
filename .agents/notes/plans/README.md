# Plans — index and retention rule

`.agents/PLAN.md` is the canonical work list (TODO / BACKLOG /
DECISIONS). This directory holds the detailed plan or contract
behind a PLAN row, a governing system contract, or a module
contract that code or artefacts link to. Product requirements live in
`.agents/PRD.md`; rules live in `.agents/AGENTS.md`; remaining
parity work lives in `.agents/notes/requirements/`; every implemented panel
and system has its current requirements in `.agents/notes/requirements/`,
which link the detailed future plans here. A contract is either a plan
(future, here) or requirements (implemented); there is no contracts
directory.

## Retention rule

- A plan for BACKLOG or DECISIONS work stays while its PLAN row
  stays, and its status line names the current PLAN rows and gate
  (approved, deferred, under review, do-not-implement). PLAN
  renumbering updates these status lines in the same change.
- A governing contract (database, toolbar, test floor, autonomy,
  release/version, profile and app master plans) stays while it
  governs, and is updated in the same change when reality moves.
- A shipped slice plan stays only while code or artefacts link it as
  the module contract. When that link is retired — or the slice
  record's behaviour is carried inline by its requirements
  checklist and nothing links the plan — the plan is removed in
  the same change, with any dangling references stripped; git
  history is the record, and current counts live in the parity
  checklist and PLAN, never in slice-time status lines.
  Implemented plans that code links as the module contract, and
  governing contracts, stay and are kept current.
- Superseded plans are removed, with any still-live content merged
  into the governing plan first. Docs state what the system is
  and does now, with current facts and next actions.

## Live plans (PLAN rows)

Row numbers are PLAN positions at the last index update
(2026-12-29, 263 plans retained); PLAN is canonical when
they move. Every other retained plan is a governing contract or a
module contract code or requirements link to (complete index
below); implemented slice plans whose behaviour the requirements
checklists and master plans carry inline are removed, with
references stripped in the same change.

| Plan | PLAN rows |
| --- | --- |
| [autonomy.md](autonomy.md) | 33 |
| [browser-keychain-trust-boundary.md](browser-keychain-trust-boundary.md) | 102 |
| [cordis-plugin-system.md](cordis-plugin-system.md) | 3-4, 6, 37 |
| [custom-links.md](custom-links.md) | 57, 112 |
| [database-design.md](database-design.md) | 23 |
| [game-dev.md](game-dev.md) | 119-126 |
| [github-without-gh-cli.md](github-without-gh-cli.md) | 5 |
| [language-pack-format.md](language-pack-format.md) | 54 |
| [layout-edit-everything.md](layout-edit-everything.md) | 28 |
| [multipackage-workspace.md](multipackage-workspace.md) | 37 |
| [museic-signing-renewal.md](museic-signing-renewal.md) | 58 |
| [project-management.md](project-management.md) | 118 |
| [update-and-version-switching.md](update-and-version-switching.md) | 105 |
| [vscode-format-extended.md](vscode-format-extended.md) | 29 |

## Governing entry points

- Database: [database-design.md](database-design.md),
  [database-contracts.md](database-contracts.md)
- Shell: [global-toolbar.md](global-toolbar.md),
  [desktop-tiling.md](desktop-tiling.md),
  [vscode-profile.md](vscode-profile.md),
  [settings-per-profile.md](settings-per-profile.md)
- Quality and release: [test-floor.md](test-floor.md),
  [autonomy.md](autonomy.md),
  [release-assets.md](release-assets.md),
  [commit-count-versioning.md](commit-count-versioning.md)
- App masters: [music-app.md](music-app.md),
  [sheet-app.md](sheet-app.md), [slide-app.md](slide-app.md),
  [video-player.md](video-player.md),
  [github-client.md](github-client.md),
  [blender-editor.md](blender-editor.md),
  [fusion360-editor.md](fusion360-editor.md),
  [illustrator-editor.md](illustrator-editor.md),
  [kicad-editor.md](kicad-editor.md),
  [photoshop-editor.md](photoshop-editor.md)

## Complete index

Every retained plan, grouped by family. A plan leaves this index
only by leaving the directory (retention rule above).

### app (1)

[app-version-display.md](app-version-display.md)

### async (1)

[async-ownership.md](async-ownership.md)

### autonomy.md (1)

[autonomy.md](autonomy.md)

### blender (7)

[blender-animation.md](blender-animation.md), [blender-armature.md](blender-armature.md), [blender-editor.md](blender-editor.md), [blender-geometry-nodes.md](blender-geometry-nodes.md), [blender-grease-pencil.md](blender-grease-pencil.md), [blender-particles.md](blender-particles.md), [blender-physics.md](blender-physics.md)

### browser (1)

[browser-keychain-trust-boundary.md](browser-keychain-trust-boundary.md)

### cad (19)

[cad-accessibility-i18n.md](cad-accessibility-i18n.md), [cad-bodies.md](cad-bodies.md), [cad-draft-combine.md](cad-draft-combine.md), [cad-dress-up.md](cad-dress-up.md), [cad-export.md](cad-export.md), [cad-form-sculpting.md](cad-form-sculpting.md), [cad-form.md](cad-form.md), [cad-history-depth.md](cad-history-depth.md), [cad-hole-thread.md](cad-hole-thread.md), [cad-import.md](cad-import.md), [cad-patterns.md](cad-patterns.md), [cad-sketch-dimensions.md](cad-sketch-dimensions.md), [cad-sketch-geometry.md](cad-sketch-geometry.md), [cad-sketch-planes.md](cad-sketch-planes.md), [cad-surface-depth.md](cad-surface-depth.md), [cad-surfaces.md](cad-surfaces.md), [cad-verification.md](cad-verification.md), [cad-viewport-interaction.md](cad-viewport-interaction.md), [cad-viewport.md](cad-viewport.md)

### ci (1)

[ci-up-to-date-branches.md](ci-up-to-date-branches.md)

### commit (1)

[commit-count-versioning.md](commit-count-versioning.md)

### context (1)

[context-bus.md](context-bus.md)

### cordis (1)

[cordis-plugin-system.md](cordis-plugin-system.md)

### custom (1)

[custom-links.md](custom-links.md)

### data (1)

[data-folder.md](data-folder.md)

### database (2)

[database-contracts.md](database-contracts.md), [database-design.md](database-design.md)

### declarative (1)

[declarative-layout.md](declarative-layout.md)

### desktop (1)

[desktop-tiling.md](desktop-tiling.md)

### document (33)

[document-accessibility.md](document-accessibility.md), [document-arrange.md](document-arrange.md), [document-charts.md](document-charts.md), [document-code-merge.md](document-code-merge.md), [document-collaboration.md](document-collaboration.md), [document-content-controls.md](document-content-controls.md), [document-design.md](document-design.md), [document-dictate-editor.md](document-dictate-editor.md), [document-draw.md](document-draw.md), [document-equations.md](document-equations.md), [document-fields.md](document-fields.md), [document-file-formats.md](document-file-formats.md), [document-header-footer.md](document-header-footer.md), [document-insert-pages.md](document-insert-pages.md), [document-insert-pictures.md](document-insert-pictures.md), [document-insert-tables.md](document-insert-tables.md), [document-insert-text.md](document-insert-text.md), [document-keyboard-shortcuts.md](document-keyboard-shortcuts.md), [document-layout.md](document-layout.md), [document-links.md](document-links.md), [document-lists.md](document-lists.md), [document-macros.md](document-macros.md), [document-mailings.md](document-mailings.md), [document-printing.md](document-printing.md), [document-references.md](document-references.md), [document-review.md](document-review.md), [document-sections.md](document-sections.md), [document-shapes-icons.md](document-shapes-icons.md), [document-smartart.md](document-smartart.md), [document-style-sets.md](document-style-sets.md), [document-symbols.md](document-symbols.md), [document-tables.md](document-tables.md), [document-view.md](document-view.md)

### fusion360 (1)

[fusion360-editor.md](fusion360-editor.md)

### game (1)

[game-dev.md](game-dev.md)

### github (5)

[github-client.md](github-client.md), [github-codespaces-copilot.md](github-codespaces-copilot.md), [github-dependabot-fix.md](github-dependabot-fix.md), [github-i18n.md](github-i18n.md), [github-without-gh-cli.md](github-without-gh-cli.md)

### global (1)

[global-toolbar.md](global-toolbar.md)

### host (1)

[host-access.md](host-access.md)

### icon (1)

[icon-size-tokens.md](icon-size-tokens.md)

### illustrator (1)

[illustrator-editor.md](illustrator-editor.md)

### image (3)

[image-detail-verification.md](image-detail-verification.md), [image-filter-verification.md](image-filter-verification.md), [image-raw-verification.md](image-raw-verification.md)

### import (1)

[import-migrate.md](import-migrate.md)

### kicad (12)

[kicad-board-canvas.md](kicad-board-canvas.md), [kicad-board-graphics.md](kicad-board-graphics.md), [kicad-board-navigation.md](kicad-board-navigation.md), [kicad-board-setup.md](kicad-board-setup.md), [kicad-board-sync.md](kicad-board-sync.md), [kicad-custom-rules.md](kicad-custom-rules.md), [kicad-design-rule-settings.md](kicad-design-rule-settings.md), [kicad-editor.md](kicad-editor.md), [kicad-placement-depth.md](kicad-placement-depth.md), [kicad-schematic-clipboard.md](kicad-schematic-clipboard.md), [kicad-schematic-editor.md](kicad-schematic-editor.md), [kicad-view3d-models.md](kicad-view3d-models.md)

### language (1)

[language-pack-format.md](language-pack-format.md)

### layout (1)

[layout-edit-everything.md](layout-edit-everything.md)

### login (1)

[login-2fa.md](login-2fa.md)

### lsp.md (1)

[lsp.md](lsp.md)

### mcp (1)

[mcp-app-api.md](mcp-app-api.md)

### motion (1)

[motion-and-focus.md](motion-and-focus.md)

### multipackage (1)

[multipackage-workspace.md](multipackage-workspace.md)

### museic (1)

[museic-signing-renewal.md](museic-signing-renewal.md)

### music (21)

[music-accessibility.md](music-accessibility.md), [music-acquisition.md](music-acquisition.md), [music-app.md](music-app.md), [music-browsing-depth.md](music-browsing-depth.md), [music-catalogue-depth.md](music-catalogue-depth.md), [music-dynamic-mixes.md](music-dynamic-mixes.md), [music-formats.md](music-formats.md), [music-library-health.md](music-library-health.md), [music-library-sources.md](music-library-sources.md), [music-lyrics-depth.md](music-lyrics-depth.md), [music-mcp-automation.md](music-mcp-automation.md), [music-metadata-depth.md](music-metadata-depth.md), [music-performance.md](music-performance.md), [music-playback-engine.md](music-playback-engine.md), [music-playlist-depth.md](music-playlist-depth.md), [music-podcast-depth.md](music-podcast-depth.md), [music-privacy.md](music-privacy.md), [music-remote-sources.md](music-remote-sources.md), [music-residency-depth.md](music-residency-depth.md), [music-residency.md](music-residency.md), [music-settings-depth.md](music-settings-depth.md)

### one (1)

[one-shell-sidebar.md](one-shell-sidebar.md)

### passkeys.md (1)

[passkeys.md](passkeys.md)

### photoshop (1)

[photoshop-editor.md](photoshop-editor.md)

### project (1)

[project-management.md](project-management.md)

### release (1)

[release-assets.md](release-assets.md)

### remote (3)

[remote-host-shell.md](remote-host-shell.md), [remote-server-login.md](remote-server-login.md), [remote-tailscale.md](remote-tailscale.md)

### repo (1)

[repo-selector.md](repo-selector.md)

### server (1)

[server-processing-phase-1.md](server-processing-phase-1.md)

### service (1)

[service-keys.md](service-keys.md)

### settings (2)

[settings-cleanup.md](settings-cleanup.md), [settings-per-profile.md](settings-per-profile.md)

### setup (2)

[setup-panel-redesign.md](setup-panel-redesign.md), [setup-state.md](setup-state.md)

### sheet (22)

[sheet-app.md](sheet-app.md), [sheet-audit.md](sheet-audit.md), [sheet-calculation.md](sheet-calculation.md), [sheet-cell-styles.md](sheet-cell-styles.md), [sheet-charts.md](sheet-charts.md), [sheet-clipboard.md](sheet-clipboard.md), [sheet-find-replace.md](sheet-find-replace.md), [sheet-forecast.md](sheet-forecast.md), [sheet-format.md](sheet-format.md), [sheet-functions.md](sheet-functions.md), [sheet-links-symbols.md](sheet-links-symbols.md), [sheet-outline.md](sheet-outline.md), [sheet-page-setup.md](sheet-page-setup.md), [sheet-review.md](sheet-review.md), [sheet-sort-filter.md](sheet-sort-filter.md), [sheet-structure.md](sheet-structure.md), [sheet-styles.md](sheet-styles.md), [sheet-tables.md](sheet-tables.md), [sheet-themes.md](sheet-themes.md), [sheet-view.md](sheet-view.md), [sheet-what-if.md](sheet-what-if.md), [sheet-workbook-file.md](sheet-workbook-file.md)

### slide (5)

[slide-app.md](slide-app.md), [slide-record.md](slide-record.md), [slide-review.md](slide-review.md), [slide-show.md](slide-show.md), [slide-transitions.md](slide-transitions.md)

### ssh (1)

[ssh-hosts.md](ssh-hosts.md)

### streaming (1)

[streaming-caps.md](streaming-caps.md)

### styling (13)

[styling-account-control.md](styling-account-control.md), [styling-concentric-radius.md](styling-concentric-radius.md), [styling-geometry-probe.md](styling-geometry-probe.md), [styling-icon-pack.md](styling-icon-pack.md), [styling-layer-diff.md](styling-layer-diff.md), [styling-min-target.md](styling-min-target.md), [styling-minimize-effect.md](styling-minimize-effect.md), [styling-profile-inheritance.md](styling-profile-inheritance.md), [styling-rail-overflow-menu.md](styling-rail-overflow-menu.md), [styling-ratchet-gate.md](styling-ratchet-gate.md), [styling-structured-editors.md](styling-structured-editors.md), [styling-theme-import.md](styling-theme-import.md), [styling-zoom-level.md](styling-zoom-level.md)

### test (1)

[test-floor.md](test-floor.md)

### typed (1)

[typed-trpc-boundaries.md](typed-trpc-boundaries.md)

### update (1)

[update-and-version-switching.md](update-and-version-switching.md)

### uuidv7 (1)

[uuidv7-serial-migration.md](uuidv7-serial-migration.md)

### ux (44)

[ux-forms-craft-close.md](ux-forms-craft-close.md), [ux-p0-phase1.md](ux-p0-phase1.md), [ux-phase10.md](ux-phase10.md), [ux-phase12.md](ux-phase12.md), [ux-phase14.md](ux-phase14.md), [ux-phase15.md](ux-phase15.md), [ux-phase16.md](ux-phase16.md), [ux-phase17.md](ux-phase17.md), [ux-phase18.md](ux-phase18.md), [ux-phase19.md](ux-phase19.md), [ux-phase20.md](ux-phase20.md), [ux-phase21.md](ux-phase21.md), [ux-phase22.md](ux-phase22.md), [ux-phase23.md](ux-phase23.md), [ux-phase24.md](ux-phase24.md), [ux-phase25.md](ux-phase25.md), [ux-phase26.md](ux-phase26.md), [ux-phase27.md](ux-phase27.md), [ux-phase29.md](ux-phase29.md), [ux-phase30.md](ux-phase30.md), [ux-phase31.md](ux-phase31.md), [ux-phase32.md](ux-phase32.md), [ux-phase33.md](ux-phase33.md), [ux-phase34.md](ux-phase34.md), [ux-phase35.md](ux-phase35.md), [ux-phase36.md](ux-phase36.md), [ux-phase37.md](ux-phase37.md), [ux-phase38.md](ux-phase38.md), [ux-phase39.md](ux-phase39.md), [ux-phase4.md](ux-phase4.md), [ux-phase40.md](ux-phase40.md), [ux-phase41.md](ux-phase41.md), [ux-phase42.md](ux-phase42.md), [ux-phase43.md](ux-phase43.md), [ux-phase44.md](ux-phase44.md), [ux-phase45.md](ux-phase45.md), [ux-phase46.md](ux-phase46.md), [ux-phase48.md](ux-phase48.md), [ux-phase5.md](ux-phase5.md), [ux-phase52.md](ux-phase52.md), [ux-phase6.md](ux-phase6.md), [ux-phase7.md](ux-phase7.md), [ux-phase8.md](ux-phase8.md), [ux-phase9.md](ux-phase9.md)

### video (5)

[video-cast-dlna.md](video-cast-dlna.md), [video-disc-navigation.md](video-disc-navigation.md), [video-extensions-control.md](video-extensions-control.md), [video-player.md](video-player.md), [video-sout-watch.md](video-sout-watch.md)

### vscode (23)

[vscode-color-keys-batch2.md](vscode-color-keys-batch2.md), [vscode-color-keys-batch3.md](vscode-color-keys-batch3.md), [vscode-color-keys-batch4.md](vscode-color-keys-batch4.md), [vscode-color-keys-batch5.md](vscode-color-keys-batch5.md), [vscode-color-keys.md](vscode-color-keys.md), [vscode-commands-batch3.md](vscode-commands-batch3.md), [vscode-commands-batch4.md](vscode-commands-batch4.md), [vscode-file-nesting.md](vscode-file-nesting.md), [vscode-format-extended.md](vscode-format-extended.md), [vscode-keybindings-json.md](vscode-keybindings-json.md), [vscode-panel-preferred-themes.md](vscode-panel-preferred-themes.md), [vscode-profile.md](vscode-profile.md), [vscode-search-editor.md](vscode-search-editor.md), [vscode-settings-batch2.md](vscode-settings-batch2.md), [vscode-settings-batch3.md](vscode-settings-batch3.md), [vscode-settings-batch4.md](vscode-settings-batch4.md), [vscode-settings-batch5.md](vscode-settings-batch5.md), [vscode-terminal-profiles.md](vscode-terminal-profiles.md), [vscode-theme-format.md](vscode-theme-format.md), [vscode-when-clauses.md](vscode-when-clauses.md), [vscode-workbench-behaviour.md](vscode-workbench-behaviour.md), [vscode-workbench-chrome-2.md](vscode-workbench-chrome-2.md), [vscode-workbench-chrome.md](vscode-workbench-chrome.md)

### yaml (1)

[yaml-swap.md](yaml-swap.md)

