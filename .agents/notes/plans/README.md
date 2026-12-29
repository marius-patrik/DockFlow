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
  the module contract. When that link is retired, the plan is
  removed in the same change; git history is the record, and
  current counts live in the parity checklist and PLAN, never in
  slice-time status lines.
- Superseded plans are removed, with any still-live content merged
  into the governing plan first. Docs state what the system is
  and does now, with current facts and next actions.

## Live plans (PLAN BACKLOG / DECISIONS)

| Plan | PLAN rows | Gate |
| --- | --- | --- |
| [autonomy.md](autonomy.md) | 59 | Stryker later (fast-check on dev) |
| [browser-keychain-trust-boundary.md](browser-keychain-trust-boundary.md) | 119 | companion extension later |
| [cad-import.md](cad-import.md) | 64-66 | BACKLOG |
| [cordis-plugin-system.md](cordis-plugin-system.md) | 152-156 | reviewed, approval deferred |
| [custom-links.md](custom-links.md) | 161 | deep links under review |
| [database-design.md](database-design.md) | 2-53 | DB wiring after TODO clears |
| [declarative-layout.md](declarative-layout.md) | 36-39 | BACKLOG |
| [desktop-tiling.md](desktop-tiling.md) | 28 | BACKLOG |
| [game-dev.md](game-dev.md) | 144-151 | deferred |
| [github-without-gh-cli.md](github-without-gh-cli.md) | 107-109 | all sign-in options decided |
| [language-pack-format.md](language-pack-format.md) | 113-116 | approved, not implemented yet |
| [layout-edit-everything.md](layout-edit-everything.md) | 22-25 | BACKLOG |
| [multipackage-workspace.md](multipackage-workspace.md) | 135-139 | reviewed, approval deferred |
| [project-management.md](project-management.md) | 143 | deferred |
| [remote-tailscale.md](remote-tailscale.md) | 26-27 | BACKLOG |
| [update-and-version-switching.md](update-and-version-switching.md) | 140-142 | host update under review |
| [vscode-format-extended.md](vscode-format-extended.md) | 54-57 | approved, BACKLOG |
| [vscode-theme-format.md](vscode-theme-format.md) | 54-57 programme | companion colour-theme plan |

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
