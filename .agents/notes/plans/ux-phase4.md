# UX programme phase 4 — Help menu completion

Contract for the phase-4 slice of `.agents/notes/requirements/ux.md` (§16 P0
help surface, §2 P0 menus complete and honest). Positive statements of
what the system does. Styling/UX is the priority programme; every piece works through the shared systems (keybinding
registry, command palette, theme vars, i18n EN/CS/SK) with no profile
special cases.

## One Help centre, every entry a command

- `help.shortcuts` (phase 3), `help.tour`, `help.setup`,
  `help.whats-new`, `help.about` and `help.report-problem` are
  registered keybinding-registry commands (category Help), so each is
  reachable from the command palette, rebindable in Settings, and
  listed in the shortcut cheat sheet when bound.
- The menubar Help menu carries the same six entries with their
  current shortcut labels; selecting one runs the same handler the
  palette runs (via the `dockflow:help` shell event), so menu and
  palette can never diverge. The menubar's former private
  shortcuts/about dialogs are retired in favour of the shared
  surfaces.
- The Help centre dialog is lazy-loaded on first open and opens at
  the requested section: guided tour, setup checklist, what's new,
  about, report a problem. Section tabs switch in place.

## Sections

- **Guided tour**: replayable steps for the omnibar, command palette,
  context menus, global toolbar and profiles; each step has a Try
  action that runs the real surface (opens the palette, opens
  Settings) instead of describing it only.
- **Setup checklist**: the shared first-run checklist component
  (`SetupChecklist`), reachable after dismissal from Help.
- **What's new**: dated entries from `packages/client/src/lib/help/whats-new.ts`,
  newest first, each naming the surface it changed.
- **About**: app name, version (single source `APP_VERSION` in
  `packages/client/src/lib/help/app-version.ts`), and what the app is.
- **Report a problem**: a diagnostics bundle the user previews,
  copies, or downloads as JSON. The bundle is built by the pure
  `buildDiagnosticsBundle` (`packages/client/src/lib/help/diagnostics-bundle.ts`) from
  version, user agent, language, online state, viewport, active
  panel and open-panel count. It contains no account identity, no
  file paths, no settings values and no tokens; `redactDiagnosticsText`
  strips emails, bearer tokens, long hex/base64 secrets and home
  paths from any free text included.

## Verification

- `.dev/tests/unit/help-diagnostics.test.ts`: bundle shape, redaction of
  email/token/path, what's-new ordering.
- Biome clean on touched files; scoped typecheck of new files.
- Boxes in `.agents/notes/requirements/ux.md` flip only for the verified
  sub-items, with the evidence named in the same change.

Status 2026-12-27: built and unit-tested (3/3); Biome clean on new
files (pre-existing naming warnings in i18n). Headless screenshot and
full typecheck pending a quieter VM, as with phase 3.
