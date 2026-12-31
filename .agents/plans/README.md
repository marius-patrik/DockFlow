# Plans — index and retention rule

GitHub issues are the canonical work list. This directory holds the detailed plan or contract
behind an issue, a governing system contract, or a module
contract that code or artefacts link to. Product requirements live in
`.agents/PRD.md`; rules live in `.agents/AGENTS.md`; remaining
parity work lives in `.agents/requirements/`; every implemented panel
and system has its current requirements in `.agents/requirements/`,
which link the detailed future plans here. A contract is either a plan
(future, here) or requirements (implemented); there is no contracts
directory.

## Retention rule

- A plan for later or approval-gated work stays while its issue
  stays, and its status line names the current issue and gate
  (approved, deferred, under review, do-not-implement).
- A governing contract (database, toolbar, test floor, autonomy,
  release/version, profile and app master plans) stays while it
  governs, and is updated in the same change when reality moves.
- A shipped slice plan whose behaviour is carried inline by its
  requirements checklist and nothing links is removed in the same
  change, with any dangling references stripped; git history is
  the record, and current counts live in the parity checklist and
  the owning issue, never in slice-time status lines. An implemented module
  contract that code links is requirements, not a plan: it lives in
  `.agents/requirements/` beside the owning checklist (the Sheet, Document and implemented module-contract families
  are converted; code links the requirements file),
  kept current in the same change as behaviour. Governing
  contracts and app master plans stay here while they govern
  future work.
- Superseded plans are removed, with any still-live content merged
  into the governing plan first. Docs state what the system is
  and does now, with current facts and next actions.

## Live plans (issues)

The numbers below are legacy PLAN positions; the owning GitHub
issue is canonical, and the retained-plan count lives only in the
generated complete index below (`bun run docs:index`), never
restated by hand. Every other retained plan is a governing contract or a
module contract code or requirements link to (complete index
below); implemented slice plans whose behaviour the requirements
checklists and master plans carry inline are removed, with
references stripped in the same change.

| Plan | Legacy PLAN rows |
| --- | --- |
| [anyone-ssh-and-invites.md](anyone-ssh-and-invites.md) | 22, 52 |
| [autonomy.md](autonomy.md) | 30 |
| [cordis-plugin-system.md](cordis-plugin-system.md) | 3, 5, 33 |
| [custom-links.md](custom-links.md) | 48, 103 |
| [game-dev.md](game-dev.md) | 110-117 |
| [github-without-gh-cli.md](github-without-gh-cli.md) | 4 |
| [language-pack-format.md](language-pack-format.md) | 45 |
| [multipackage-workspace.md](multipackage-workspace.md) | 33 |
| [museic-signing-renewal.md](museic-signing-renewal.md) | 49 |
| [project-management.md](project-management.md) | 109 |
| [update-and-version-switching.md](update-and-version-switching.md) | 96 |
| [vscode-format-extended.md](vscode-format-extended.md) | 26 |

## Governing entry points

- Database: [database-design.md](database-design.md),
  [database-contracts.md](database-contracts.md)
- Shell: [desktop-tiling.md](desktop-tiling.md),
  [vscode-profile.md](vscode-profile.md),
  [settings-per-profile.md](settings-per-profile.md)
- Quality and release: [autonomy.md](autonomy.md),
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

Every retained plan, grouped by family, generated from this
directory by `bun run docs:index` (checked in verify's docs
shard). Do not hand-edit between the markers; a plan leaves this
index only by leaving the directory (retention rule above).

<!-- generated-index:start -->

127 documents, generated from this directory.

### anyone (1)

- [anyone-ssh-and-invites.md](anyone-ssh-and-invites.md) — Anyone: per-user SSH access + invite flow — plan & contract

### app (1)

- [app-version-display.md](app-version-display.md) — App version display

### autonomy (1)

- [autonomy.md](autonomy.md) — Autonomy plan — agentic coding at maximum, self-maintaining long term

### blender (4)

- [blender-animation.md](blender-animation.md) — Blender Animation — slice 31 (§13 core)
- [blender-armature.md](blender-armature.md) — Blender Armature & Rigging — slice 30 (§12 core)
- [blender-editor.md](blender-editor.md) — Plan + contract: Blender-parity 3D editor panel
- [blender-grease-pencil.md](blender-grease-pencil.md) — Blender Grease Pencil — slice 32 (§14)

### cad (11)

- [cad-accessibility-i18n.md](cad-accessibility-i18n.md) — CAD accessibility & internationalisation (parity §18 + §19 core)
- [cad-bodies.md](cad-bodies.md) — CAD bodies & components in modelling (Fusion parity §4)
- [cad-draft-combine.md](cad-draft-combine.md) — CAD draft / combine / move / align depth (parity §4, slice 31)
- [cad-dress-up.md](cad-dress-up.md) — CAD dress-up depth: fillet + chamfer (parity §4, slice 29)
- [cad-form.md](cad-form.md) — CAD form / T-spline sculpting (Fusion parity §6, slice 33)
- [cad-history-depth.md](cad-history-depth.md) — CAD history depth (Fusion parity §9, slice 34)
- [cad-hole-thread.md](cad-hole-thread.md) — CAD hole + thread depth (parity §4, slice 28)
- [cad-patterns.md](cad-patterns.md) — CAD patterns & mirror depth (parity §4, slice 30)
- [cad-surface-depth.md](cad-surface-depth.md) — CAD surface depth (Fusion parity §5, slice 32)
- [cad-surfaces.md](cad-surfaces.md) — CAD surfaces: creation + boundary editing (parity §5, slice 32)
- [cad-viewport-interaction.md](cad-viewport-interaction.md) — CAD slice 35 — Viewport interaction depth (Fusion parity §2 remainder + §1 close)

### ci (1)

- [ci-up-to-date-branches.md](ci-up-to-date-branches.md) — CI up-to-date branches + easy rebasing

### commit (1)

- [commit-count-versioning.md](commit-count-versioning.md) — Commit-count versioning

### context (1)

- [context-bus.md](context-bus.md) — Plan + contract: context bus

### cordis (1)

- [cordis-plugin-system.md](cordis-plugin-system.md) — Cordis plugin system — plan

### cursors (1)

- [cursors-deeplinks-verification.md](cursors-deeplinks-verification.md) — Verification runbook: diagram cursors two-window + deep links installed-app

### custom (1)

- [custom-links.md](custom-links.md) — Plan + contract: custom links for every API action

### data (1)

- [data-folder.md](data-folder.md) — `.data/` folder and resource packs

### database (2)

- [database-contracts.md](database-contracts.md) — Plan + contract: database contracts (nodes, workspaces, RLS, JSONB, migrations, outbox, search, blobs)
- [database-design.md](database-design.md) — Database design contract

### declarative (1)

- [declarative-layout.md](declarative-layout.md) — Declarative layout JSON — plan & contract

### desktop (1)

- [desktop-tiling.md](desktop-tiling.md) — Desktop tiling + floating windows — plan & contract

### fusion360 (1)

- [fusion360-editor.md](fusion360-editor.md) — Plan + contract: CAD editor (Fusion 360 parity)

### game (1)

- [game-dev.md](game-dev.md) — Dockflow Game Development — Capability Plan

### github (4)

- [github-client.md](github-client.md) — Plan + contract: GitHub client (full parity)
- [github-codespaces-copilot.md](github-codespaces-copilot.md) — GitHub Codespaces + Copilot settings (Repository slice 26)
- [github-dependabot-fix.md](github-dependabot-fix.md) — Dependabot fix PR (Repository slice 44)
- [github-without-gh-cli.md](github-without-gh-cli.md) — GitHub without the gh CLI — plan

### host (1)

- [host-access.md](host-access.md) — Host access flag — contract

### icon (1)

- [icon-size-tokens.md](icon-size-tokens.md) — Icon size tokens

### illustrator (1)

- [illustrator-editor.md](illustrator-editor.md) — Plan + contract: Illustrator-parity vector editor panel

### image (3)

- [image-detail-verification.md](image-detail-verification.md) — Image slice 26 — Additional detail verification (§41)
- [image-filter-verification.md](image-filter-verification.md) — Image slice 20 — filter-by-filter verification (§35)
- [image-raw-verification.md](image-raw-verification.md) — Image slice 21 — Camera Raw panel-by-panel verification (§36)

### import (1)

- [import-migrate.md](import-migrate.md) — Import / migrate (UX §1)

### kicad (8)

- [kicad-board-canvas.md](kicad-board-canvas.md) — PCB canvas & navigation (slice 44)
- [kicad-board-navigation.md](kicad-board-navigation.md) — KiCad board navigation, inspect, measure, find (slice 40)
- [kicad-board-setup.md](kicad-board-setup.md) — KiCad board setup completion (PCB slice 33)
- [kicad-board-sync.md](kicad-board-sync.md) — KiCad board synchronisation (slice 31)
- [kicad-editor.md](kicad-editor.md) — Plan + contract: KiCad-parity PCB designer panel
- [kicad-schematic-clipboard.md](kicad-schematic-clipboard.md) — KiCad schematic clipboard + drag-keep-connections (slice 43)
- [kicad-schematic-editor.md](kicad-schematic-editor.md) — KiCad schematic editor depth (slice 26)
- [kicad-view3d-models.md](kicad-view3d-models.md) — KiCad 3D viewer models & presentation (PCB slice 41, parity §6)

### language (1)

- [language-pack-format.md](language-pack-format.md) — Language packs — VS Code format, extended

### lsp (1)

- [lsp.md](lsp.md) — LSP — plan & contract (editor + agents)

### mcp (1)

- [mcp-app-api.md](mcp-app-api.md) — Plan + contract: Dockflow MCP server (entire app API as MCP)

### multipackage (1)

- [multipackage-workspace.md](multipackage-workspace.md) — Multipackage workspace — plan

### museic (1)

- [museic-signing-renewal.md](museic-signing-renewal.md) — museic free-team signing renewal

### music (17)

- [music-acquisition.md](music-acquisition.md) — Music acquisition depth (slice 45)
- [music-app.md](music-app.md) — Plan + contract: Music app (Spotify + Apple Music parity, personal files)
- [music-browsing-depth.md](music-browsing-depth.md) — Music browsing depth (slice 36)
- [music-catalogue-depth.md](music-catalogue-depth.md) — Music catalogue depth — Discogs, artist/album pages, wishlist (slice 35)
- [music-dynamic-mixes.md](music-dynamic-mixes.md) — Music dynamic mixes (slice 38)
- [music-formats.md](music-formats.md) — Music formats & codecs (slice 28)
- [music-library-sources.md](music-library-sources.md) — Music library sources & ingestion (slice 39)
- [music-lyrics-depth.md](music-lyrics-depth.md) — Music lyrics depth (slice 40)
- [music-metadata-depth.md](music-metadata-depth.md) — Music metadata & artwork depth (slice 29)
- [music-playback-engine.md](music-playback-engine.md) — Music playback engine depth (slice 32)
- [music-playlist-depth.md](music-playlist-depth.md) — Music playlist depth (slice 37)
- [music-podcast-depth.md](music-podcast-depth.md) — Music podcast & audiobook depth (slice 41)
- [music-privacy.md](music-privacy.md) — Music privacy, safety & legal (slice 26)
- [music-remote-sources.md](music-remote-sources.md) — Music free & legal remote sources (slice 33)
- [music-residency-depth.md](music-residency-depth.md) — Music library residency depth — client-device sources (slice 44)
- [music-residency.md](music-residency.md) — Music library residency — locations model (slice 34)
- [music-settings-depth.md](music-settings-depth.md) — Music settings depth (slice 27)

### oauth (1)

- [oauth-grants.md](oauth-grants.md) — OAuth grants for MCP/API access — status: implemented

### one (1)

- [one-shell-sidebar.md](one-shell-sidebar.md) — One shell sidebar

### photoshop (1)

- [photoshop-editor.md](photoshop-editor.md) — Photoshop-Parity Raster Image Editor — Plan + Contract

### project (1)

- [project-management.md](project-management.md) — Project Management app — plan + contracts

### remote (3)

- [remote-host-shell.md](remote-host-shell.md) — Remote host-shell
- [remote-server-login.md](remote-server-login.md) — Remote server login — plan & contract
- [remote-tailscale.md](remote-tailscale.md) — Remote — Tailscale client + SSH hosts, one tab

### settings (2)

- [settings-cleanup.md](settings-cleanup.md) — Settings cleanup — contract
- [settings-per-profile.md](settings-per-profile.md) — Settings per profile

### setup (1)

- [setup-panel-redesign.md](setup-panel-redesign.md) — Setup modal + panel menu redesign

### sheet (1)

- [sheet-app.md](sheet-app.md) — Sheet app — contract

### slide (3)

- [slide-app.md](slide-app.md) — Plan + contract: Slide app (PowerPoint parity)
- [slide-record.md](slide-record.md) — Slide slice 19 contract — Record (§9)
- [slide-review.md](slide-review.md) — Slide slice 20 contract — Review (§10)

### ssh (1)

- [ssh-hosts.md](ssh-hosts.md) — SSH hosts — plan & contract

### styling (5)

- [styling-icon-pack.md](styling-icon-pack.md) — Styling §F — icon pack format + import
- [styling-layer-diff.md](styling-layer-diff.md) — Styling §W — layer diff view + profile export completeness
- [styling-profile-inheritance.md](styling-profile-inheritance.md) — Styling §W — profile inheritance + per-profile keybindings layer
- [styling-ratchet-gate.md](styling-ratchet-gate.md) — Styling DRY audit E — typography / spacing / iconography + enforcement
- [styling-theme-import.md](styling-theme-import.md) — Styling: import macOS / Windows / VS Code theme files (§X)

### update (1)

- [update-and-version-switching.md](update-and-version-switching.md) — Host update + version switching — plan

### uuidv7 (1)

- [uuidv7-serial-migration.md](uuidv7-serial-migration.md) — Serial PK → UUIDv7 migration (issue #305)

### ux (12)

- [ux-p0-phase1.md](ux-p0-phase1.md) — UX P0 phase 1 — plan + contract
- [ux-phase12.md](ux-phase12.md) — UX phase 12 — Empty-workspace launchpad
- [ux-phase14.md](ux-phase14.md) — UX phase 14 — profile picker during onboarding
- [ux-phase17.md](ux-phase17.md) — UX phase 17 — first-use coach marks
- [ux-phase23.md](ux-phase23.md) — UX phase 23 — notification preferences and quiet hours
- [ux-phase24.md](ux-phase24.md) — UX phase 24 — opt-in sound design
- [ux-phase25.md](ux-phase25.md) — UX phase 25 — opt-in OS notifications
- [ux-phase27.md](ux-phase27.md) — UX phase 27 — chat drafts survive reload, panel close and switching
- [ux-phase29.md](ux-phase29.md) — UX phase 29 — input attributes by field kind
- [ux-phase33.md](ux-phase33.md) — UX phase 33 — smart defaults from context
- [ux-phase5.md](ux-phase5.md) — UX programme phase 5 — motion honoured everywhere
- [ux-phase9.md](ux-phase9.md) — UX phase 9 — dangerous settings confirm on enable

### video (3)

- [video-cast-dlna.md](video-cast-dlna.md) — Video slice 20 — UPnP/DLNA, Cast & Renderers (§24)
- [video-player.md](video-player.md) — Video Player (VLC Parity) — Plan + Contract
- [video-sout-watch.md](video-sout-watch.md) — Video slice 19 — Stream output completion + watch together (§21, §20 HW status)

### vscode (17)

- [vscode-color-keys.md](vscode-color-keys.md) — VS Code theme colour keys (§29 batch)
- [vscode-commands-batch3.md](vscode-commands-batch3.md) — VS Code commands batch 3 (parity §30)
- [vscode-commands-batch4.md](vscode-commands-batch4.md) — VS Code commands batch 4 (parity §30)
- [vscode-format-extended.md](vscode-format-extended.md) — VS Code format, extended — icons, settings, profiles
- [vscode-keybindings-json.md](vscode-keybindings-json.md) — VS Code slice 9 remainder — keybindings.json schema + editor
- [vscode-panel-preferred-themes.md](vscode-panel-preferred-themes.md) — VS Code panel alignment + preferred colour themes (slice 9 long tail 8)
- [vscode-profile.md](vscode-profile.md) — VS Code profile — exact-match plan + contract
- [vscode-settings-batch2.md](vscode-settings-batch2.md) — VS Code parity — settings batch 2 (§28)
- [vscode-settings-batch3.md](vscode-settings-batch3.md) — VS Code parity — settings batch 3 (§28)
- [vscode-settings-batch4.md](vscode-settings-batch4.md) — VS Code parity — settings batch 4 (§28)
- [vscode-settings-batch5.md](vscode-settings-batch5.md) — VS Code parity next21 — settings batch 5 (§28) + colour batch 6 (§29)
- [vscode-terminal-profiles.md](vscode-terminal-profiles.md) — VS Code terminal profiles & shell integration (slice 9 remainder)
- [vscode-theme-format.md](vscode-theme-format.md) — VS Code theme format as Dockflow's theme format, extended
- [vscode-when-clauses.md](vscode-when-clauses.md) — VS Code slice 9 remainder — when-clause keybindings
- [vscode-workbench-behaviour.md](vscode-workbench-behaviour.md) — VS Code workbench behaviour settings (slice 9 long tail 6)
- [vscode-workbench-chrome-2.md](vscode-workbench-chrome-2.md) — VS Code workbench chrome settings (slice 9 long tail 7)
- [vscode-workbench-chrome.md](vscode-workbench-chrome.md) — VS Code workbench chrome & tree settings (slice 9 long tail 5)

### yaml (1)

- [yaml-swap.md](yaml-swap.md) — YAML swap (Decision: "swap all the json files to yaml")

<!-- generated-index:end -->
