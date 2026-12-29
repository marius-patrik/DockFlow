# Contracts

Every implemented Dockflow panel and system has a current contract in
this directory: purpose, user-visible behaviour, API and data,
configuration, invariants, and verification, with links to the
detailed slice contracts in `.agents/plans/`, the architecture
decisions in `.agents/decisions/`, and the feature requirements in
`.agents/requirements/`. Product status lives in `.agents/PRD.md`;
the work list lives in `.agents/PLAN.md`; binding rules live in
`.agents/AGENTS.md`.

A change that adds a panel or system, or changes its behaviour, API,
persistence, or configuration, updates its contract in the same
change. Coverage is gate-tested against the panel registry
(`tests/unit/contracts-coverage.test.ts`).

## Panels

- [Explorer](files.md)
- [Source Control](git.md)
- [Repository](github.md)
- [Diagram](flow.md)
- [Database](data.md)
- [Agent](agent.md)
- [Browser](browser.md)
- [Keychain](keychain.md)
- [Document](document.md)
- [Image](image.md)
- [Slide](slide.md)
- [Sheet](sheet.md)
- [Vector](illustrator.md)
- [Terminal](terminal.md)
- [Problems](problems.md)
- [Remote](remote.md)
- [3D Model](blender.md)
- [PCB](kicad.md)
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

## Reference contracts

- [Architecture](architecture.md)
- [Gotchas](gotchas.md)
- [Code quality](code-quality.md)
- [Golden-task eval](golden-tasks.md)
- [Golden eval runs](golden-eval-runs.md)
