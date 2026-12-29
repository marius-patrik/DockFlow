# Requirements

Implemented Dockflow behaviour lives here: every implemented panel and
system has current requirements (purpose, user-visible behaviour, API
and data, configuration, invariants, verification), alongside the
feature-by-feature parity, UX, styling-engine, anyone, customisation,
and improvement checklists. A box flips only when the item is
implemented and verified end to end; compound boxes flip only when
every clause verifies. Counts are measured by
`bun .dev/scripts/parity-count.ts`, never restated as the record.

Future work is a plan in `.agents/notes/plans/`, linked from the owning
requirements file. A contract is either a plan (future) or requirements
(implemented); there is no contracts directory. Product status lives in
`.agents/PRD.md`, the work list in `.agents/PLAN.md`, and architecture
decisions in `.agents/notes/decisions/`.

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
