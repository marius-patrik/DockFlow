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
  stays, and its status line names the gate (approved, deferred,
  under review, do-not-implement) and issue. PLAN row numbers are
  volatile positions and live in PLAN only; plans and this index
  name the programme or issue, never a row number.
- A governing contract (database, toolbar, test floor, autonomy,
  release/version, profile and app master plans) stays while it
  governs, and is updated in the same change when reality moves.
- A shipped slice plan whose behaviour is carried inline by its
  requirements checklist and nothing links is removed in the same
  change, with any dangling references stripped; git history is
  the record, and current counts live in the parity checklist and
  PLAN, never in slice-time status lines. An implemented module
  contract that code links is requirements, not a plan: it lives in
  `.agents/notes/requirements/` beside the owning checklist (the Sheet, Document and implemented module-contract families
  are converted; code links the requirements file),
  kept current in the same change as behaviour. Governing
  contracts and app master plans stay here while they govern
  future work.
- Superseded plans are removed, with any still-live content merged
  into the governing plan first. Docs state what the system is
  and does now, with current facts and next actions.

## Live plans (next actions)

PLAN is canonical for sequencing; this index names each live plan's
gate and next action. Every other retained plan is a governing
contract, a future plan requirements link to
(`github-without-gh-cli.md`, `vscode-theme-format.md`,
`vscode-format-extended.md` — no dedicated PLAN row), or a module
contract code or requirements link to (complete index below);
implemented slice plans whose behaviour the requirements
checklists and master plans carry inline are removed, with
references stripped in the same change. No retained plan is both
implemented and unreferenced — every plan except the three future
plans above and `uuidv7-serial-migration.md` is linked from code,
requirements, PRD, AGENTS, or PLAN, so further retirement is
conversion of code-linked module contracts to requirements (with
code-link updates), not deletion.

| Plan | Gate / next action |
| --- | --- |
| [anyone-ssh-and-invites.md](anyone-ssh-and-invites.md) | TODO implementation (per-account SSH home, invite links); invite mechanism decision in DECISIONS · Issue #275 |
| [autonomy.md](autonomy.md) | Governing contract; mutation testing awaits dependency approval (ADR-0038) |
| [cordis-plugin-system.md](cordis-plugin-system.md) | Approved; per-app plugin extraction, then runtime `.data` drop-ins · Issue #319 |
| [custom-links.md](custom-links.md) | Approved; copy-link affordances and installed-app verification; signed share links deferred · Issue #507 |
| [game-dev.md](game-dev.md) | Approval deferred in DECISIONS; do not implement until approved |
| [github-without-gh-cli.md](github-without-gh-cli.md) | Future plan requirements link to, no dedicated PLAN row; governing contract for the GitHub connection options (device flow, own OAuth app, PAT) |
| [language-pack-format.md](language-pack-format.md) | Approved; pack payload/distribution and RTL constituents · Issue #301 |
| [multipackage-workspace.md](multipackage-workspace.md) | Approved; strangler extraction per app · Issue #319 |
| [museic-signing-renewal.md](museic-signing-renewal.md) | DECISIONS ceremony: renew free-team signing · Issue #253 |
| [project-management.md](project-management.md) | Approval deferred in DECISIONS; do not implement until approved |
| [update-and-version-switching.md](update-and-version-switching.md) | D1 implemented; D2 auto-update defaults approval in DECISIONS · Issue #218 |
| [uuidv7-serial-migration.md](uuidv7-serial-migration.md) | TODO contract phase per table (expand complete); db-audit ratchet count in PLAN · Issue #305 |
| [vscode-format-extended.md](vscode-format-extended.md) | Future plan requirements link to, no dedicated PLAN row; governing contract for VS Code format/profile parity constituents |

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

Every retained plan, grouped by family. A plan leaves this index
only by leaving the directory (retention rule above).

### anyone (1)

[anyone-ssh-and-invites.md](anyone-ssh-and-invites.md)

### app (1)

[app-version-display.md](app-version-display.md)

### autonomy (1)

[autonomy.md](autonomy.md)

### blender (4)

[blender-animation.md](blender-animation.md), [blender-armature.md](blender-armature.md), [blender-editor.md](blender-editor.md), [blender-grease-pencil.md](blender-grease-pencil.md)

### cad (11)

[cad-accessibility-i18n.md](cad-accessibility-i18n.md), [cad-bodies.md](cad-bodies.md), [cad-draft-combine.md](cad-draft-combine.md), [cad-dress-up.md](cad-dress-up.md), [cad-form.md](cad-form.md), [cad-history-depth.md](cad-history-depth.md), [cad-hole-thread.md](cad-hole-thread.md), [cad-patterns.md](cad-patterns.md), [cad-surface-depth.md](cad-surface-depth.md), [cad-surfaces.md](cad-surfaces.md), [cad-viewport-interaction.md](cad-viewport-interaction.md)

### ci (1)

[ci-up-to-date-branches.md](ci-up-to-date-branches.md)

### commit (1)

[commit-count-versioning.md](commit-count-versioning.md)

### context (1)

[context-bus.md](context-bus.md)

### cordis (1)

[cordis-plugin-system.md](cordis-plugin-system.md)

### cursors (1)

[cursors-deeplinks-verification.md](cursors-deeplinks-verification.md)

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

### fusion360 (1)

[fusion360-editor.md](fusion360-editor.md)

### game (1)

[game-dev.md](game-dev.md)

### github (4)

[github-client.md](github-client.md), [github-codespaces-copilot.md](github-codespaces-copilot.md), [github-dependabot-fix.md](github-dependabot-fix.md), [github-without-gh-cli.md](github-without-gh-cli.md)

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

### kicad (8)

[kicad-board-canvas.md](kicad-board-canvas.md), [kicad-board-navigation.md](kicad-board-navigation.md), [kicad-board-setup.md](kicad-board-setup.md), [kicad-board-sync.md](kicad-board-sync.md), [kicad-editor.md](kicad-editor.md), [kicad-schematic-clipboard.md](kicad-schematic-clipboard.md), [kicad-schematic-editor.md](kicad-schematic-editor.md), [kicad-view3d-models.md](kicad-view3d-models.md)

### language (1)

[language-pack-format.md](language-pack-format.md)

### lsp (1)

[lsp.md](lsp.md)

### mcp (1)

[mcp-app-api.md](mcp-app-api.md)

### multipackage (1)

[multipackage-workspace.md](multipackage-workspace.md)

### museic (1)

[museic-signing-renewal.md](museic-signing-renewal.md)

### music (17)

[music-acquisition.md](music-acquisition.md), [music-app.md](music-app.md), [music-browsing-depth.md](music-browsing-depth.md), [music-catalogue-depth.md](music-catalogue-depth.md), [music-dynamic-mixes.md](music-dynamic-mixes.md), [music-formats.md](music-formats.md), [music-library-sources.md](music-library-sources.md), [music-lyrics-depth.md](music-lyrics-depth.md), [music-metadata-depth.md](music-metadata-depth.md), [music-playback-engine.md](music-playback-engine.md), [music-playlist-depth.md](music-playlist-depth.md), [music-podcast-depth.md](music-podcast-depth.md), [music-privacy.md](music-privacy.md), [music-remote-sources.md](music-remote-sources.md), [music-residency-depth.md](music-residency-depth.md), [music-residency.md](music-residency.md), [music-settings-depth.md](music-settings-depth.md)

### one (1)

[one-shell-sidebar.md](one-shell-sidebar.md)

### photoshop (1)

[photoshop-editor.md](photoshop-editor.md)

### project (1)

[project-management.md](project-management.md)

### remote (3)

[remote-host-shell.md](remote-host-shell.md), [remote-server-login.md](remote-server-login.md), [remote-tailscale.md](remote-tailscale.md)

### settings (2)

[settings-cleanup.md](settings-cleanup.md), [settings-per-profile.md](settings-per-profile.md)

### setup (1)

[setup-panel-redesign.md](setup-panel-redesign.md)

### sheet (1)

[sheet-app.md](sheet-app.md)

### slide (3)

[slide-app.md](slide-app.md), [slide-record.md](slide-record.md), [slide-review.md](slide-review.md)

### ssh (1)

[ssh-hosts.md](ssh-hosts.md)

### styling (5)

[styling-icon-pack.md](styling-icon-pack.md), [styling-layer-diff.md](styling-layer-diff.md), [styling-profile-inheritance.md](styling-profile-inheritance.md), [styling-ratchet-gate.md](styling-ratchet-gate.md), [styling-theme-import.md](styling-theme-import.md)

### update (1)

[update-and-version-switching.md](update-and-version-switching.md)

### uuidv7 (1)

[uuidv7-serial-migration.md](uuidv7-serial-migration.md)

### ux (12)

[ux-p0-phase1.md](ux-p0-phase1.md), [ux-phase12.md](ux-phase12.md), [ux-phase14.md](ux-phase14.md), [ux-phase17.md](ux-phase17.md), [ux-phase23.md](ux-phase23.md), [ux-phase24.md](ux-phase24.md), [ux-phase25.md](ux-phase25.md), [ux-phase27.md](ux-phase27.md), [ux-phase29.md](ux-phase29.md), [ux-phase33.md](ux-phase33.md), [ux-phase5.md](ux-phase5.md), [ux-phase9.md](ux-phase9.md)

### video (3)

[video-cast-dlna.md](video-cast-dlna.md), [video-player.md](video-player.md), [video-sout-watch.md](video-sout-watch.md)

### vscode (17)

[vscode-color-keys.md](vscode-color-keys.md), [vscode-commands-batch3.md](vscode-commands-batch3.md), [vscode-commands-batch4.md](vscode-commands-batch4.md), [vscode-format-extended.md](vscode-format-extended.md), [vscode-keybindings-json.md](vscode-keybindings-json.md), [vscode-panel-preferred-themes.md](vscode-panel-preferred-themes.md), [vscode-profile.md](vscode-profile.md), [vscode-settings-batch2.md](vscode-settings-batch2.md), [vscode-settings-batch3.md](vscode-settings-batch3.md), [vscode-settings-batch4.md](vscode-settings-batch4.md), [vscode-settings-batch5.md](vscode-settings-batch5.md), [vscode-terminal-profiles.md](vscode-terminal-profiles.md), [vscode-theme-format.md](vscode-theme-format.md), [vscode-when-clauses.md](vscode-when-clauses.md), [vscode-workbench-behaviour.md](vscode-workbench-behaviour.md), [vscode-workbench-chrome-2.md](vscode-workbench-chrome-2.md), [vscode-workbench-chrome.md](vscode-workbench-chrome.md)

### yaml (1)

[yaml-swap.md](yaml-swap.md)
