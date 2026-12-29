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

Row numbers are PLAN positions at the last index update; PLAN is
canonical when they move.

| Plan | PLAN rows | Gate |
| --- | --- | --- |
| [autonomy.md](autonomy.md) | 53 | Stryker dependency approval |
| [browser-keychain-trust-boundary.md](browser-keychain-trust-boundary.md) | 125 | companion extension later — BACKLOG |
| [cad-import.md](cad-import.md) | 51 | proprietary-format status notes |
| [cordis-plugin-system.md](cordis-plugin-system.md) | 5-8, 60 | approved programme |
| [custom-links.md](custom-links.md) | 80, 81, 135 | scheme approved; signed share links deferred |
| [database-design.md](database-design.md) | 29, 32, 35 | DB wiring in TODO sequence |
| [declarative-layout.md](declarative-layout.md) | 41 | TODO implementation |
| [game-dev.md](game-dev.md) | 142-149 | approval deferred — DECISIONS |
| [github-without-gh-cli.md](github-without-gh-cli.md) | 3, 4 | all sign-in options decided |
| [language-pack-format.md](language-pack-format.md) | 75, 76 | approved, runtime-editable locale files |
| [layout-edit-everything.md](layout-edit-everything.md) | 44 | TODO implementation |
| [multipackage-workspace.md](multipackage-workspace.md) | 59-61 | approved programme |
| [project-management.md](project-management.md) | 141 | approval deferred — DECISIONS |
| [update-and-version-switching.md](update-and-version-switching.md) | 9, 128 | manifest key TODO; auto-update defaults DECISIONS |
| [vscode-format-extended.md](vscode-format-extended.md) | 45, 46 | approved direction |
| [vscode-theme-format.md](vscode-theme-format.md) | 45, 46 programme | companion colour-theme plan |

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
