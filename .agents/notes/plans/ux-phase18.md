# UX phase 18 — what's-new deep links + version/build in About

Contract for the §16 P1 box in `.agents/notes/requirements/ux.md`:
"Changelog/what's-new on update with deep links to changed surfaces;
version + build visible in About/status."

## Problem

What's-new entries name the changed surface as plain text
("Settings → Appearance") but the user must find it themselves.
About shows a bare version with no build/update date, so "am I on
the build that has X?" is unanswerable in-app.

## Contract

- **Typed target per entry**: `WhatsNewEntry.target` is optional
  data — `{ kind: 'panel', panelId }`,
  `{ kind: 'settings', sectionId, fieldKey }`, or
  `{ kind: 'help', section }`. Entries whose surface has no
  openable home (welcome, empty workspace, status-bar switcher)
  carry no target and render no button — never a dead link.
- **One resolver**: `resolveWhatsNewTarget(entry)` in
  `packages/client/src/lib/help/` (one function per file) validates the target
  shape and returns the action descriptor, or `null` for
  missing/malformed targets. The dialog executes it through the
  existing paths only: `openPanel`, `requestSettingsField` +
  `openPanel('settings')` (the palette deep-link mechanism), or
  switching the Help section. No new navigation system, no
  profile special cases.
- **Open affordance**: entries with a target get an "Open"
  button (`help.whatsNewOpen`, EN/CS/SK) beside the surface
  line; activating it closes the dialog (except help-section
  targets, which stay in the dialog).
- **Version + build in About**: About shows `Dockflow
  <APP_VERSION>` plus the latest what's-new date as the build's
  update date, localised via `Intl.DateTimeFormat`. The date is
  derived from `WHATS_NEW[0]`, so it can never drift from the
  changelog the user is reading.
- Existing entries gain targets where a real surface exists
  (accent presets → `appearance.accentPreset`, UI zoom →
  `appearance.uiScale`, profiles → Settings, contextual help →
  Help context section, SSH hosts → Settings, LSP → Code panel,
  cheat sheet → Help tour). New entry for this slice targets
  Help → What's new itself.
- No new dependencies. On-update prompting (badge/toast when the
  version changes) remains open and is annotated on the box.

## Verification

- Unit tests `.dev/tests/unit/whats-new.test.ts`: resolver accepts
  each target kind, rejects malformed/missing targets; every
  shipped entry target is well-formed; settings targets name a
  real section + field in `settings.json`; panel targets name a
  real panel id from the registry list mirrored in the test.
- i18n parity stays green with the new key in all locales.
- Biome clean on touched files; bun build syntax check.
- Headless screenshot pending (same caveat as phases 3–17); the
  §16 box is annotated partial with that caveat.
