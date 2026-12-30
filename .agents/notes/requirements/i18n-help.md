---
title: Internationalisation and help requirements
status: implemented for EN/CS/SK, language packs and in-app help
updated: 2026-12-29
---

# Internationalisation and help

Status: implemented. EN/CS/SK ship today through i18next, and the
in-app help system is live (PRD §3–§4). Language packs install,
layer per key over the built-in locales and export losslessly;
translations inside resource packs (§7.2 of the plan) are the
remaining migration.

## Purpose

The app explains itself in-app, in the user's language: help,
shortcuts, what's new, and contextual guidance cover core tasks with
no external docs, and locale, region, and timezone are per-account
product settings.

## Behaviour and interfaces

- Languages EN/CS/SK ship from `packages/client/src/i18n/` (i18next), with a
  language-button location setting and immediate application. New
  strings land in all three locales together; count strings use CLDR
  plural forms, and microcopy follows one voice across locales.
- Layout direction is a setting (`general.layoutDirection`:
  auto/left-to-right/right-to-left) so chrome mirrors for
  right-to-left locales. Auto resolves the serving language pack's
  declared `dockflow.localization.direction` first, then derives
  direction from the locale id (script subtag, `Intl.Locale`
  textInfo); `<html dir>` and `lang` follow the active language on
  switch, pack install and settings apply. Chrome markup uses
  logical Tailwind utilities (`ms-`/`me-`/`ps-`/`pe-`/`start-`/
  `end-`/`text-start`/`text-end`/`border-s`/`border-e`) so it
  mirrors under `dir="rtl"`; the logical-properties audit
  (`.dev/tests/unit/logical-properties-audit.test.ts`) holds every
  converted surface and cluster at its exact remaining physical
  count, with physical utilities remaining only where the mechanism
  is physical (centring pairs, canvas/editor geometry, explicit
  physical side APIs). The panel-sidebar resize handle sits on the
  logical inner edge and its drag/keyboard sign flips under rtl.
- First run is guided: a dismissible welcome surface, a setup
  checklist (account → profile/theme → GitHub connect → AI provider
  key → first file/chat/document) deep-linking to the exact control,
  an empty-workspace launchpad, clearly labelled sample content with
  one-click delete, and a profile picker with live preview.
- The Help menu and Help centre provide keyboard shortcuts, guided
  tour replay, the setup checklist, what's new, about/version, and
  report-a-problem with a redacted diagnostics bundle. Contextual
  help (`?` on complex surfaces, `help.contextual` command) opens the
  Help centre context section for the active panel.
- Help search indexes shipped help content — sections, contextual
  topics, tour steps, what's-new, shortcuts, and the generated PRD
  corpus — in the active locale with English keyword synonyms and
  diacritics folding, deep-linking from the command palette and
  omnibar; it works offline and signed out.
- Interactive tutorials cover every registered panel with tick-off
  steps, progress, and reset. What's-new entries carry typed deep
  links to the changed surface, badge the Help menu while unseen,
  and toast once on update.
- Progressive disclosure: advanced surfaces introduce themselves on
  first open with a one-line purpose and a help link; coach marks
  teach the omnibar, context menus, global toolbar, and pinned
  placement one at a time, respecting reduced motion.

## Data and persistence

Language, region, and timezone persist per account with the rest of
settings (see [settings-theme.md](settings-theme.md)). Onboarding
progress, dismissed intros and coach marks, tutorial progress, and
unseen what's-new state persist on device and survive reload and
sign-in where the surface requires it.

## Configuration

`general.language` selects the interface language; profiles will carry
their own translations once language packs land, so the same key
renders with the active pack's wording. The approved pack format is
the VS Code localisation format extended: translations live inside
each resource pack under `.data/resourcepacks/<pack>/languages/`,
runtime-editable with no compile step, import/export lossless, and no
profile special cases. Until that migration lands, every pack's
`languages/` folder is empty and `packages/client/src/i18n/` is the source.

## Invariants and security

- Every user-visible string is localised; a feature is done only when
  its copy exists in EN/CS/SK and i18n parity checks pass.
- Help content ships with the app and works offline and signed out;
  diagnostics bundles are redacted before they leave the client.
- Help and onboarding never block: every surface is dismissible and
  re-openable from Help.

## Verification

`bun run verify` runs i18n parity checks, help-search and
tutorial-progress unit tests, and the shipped PRD-corpus freshness
check; screenshots evidence localised surfaces. The UX checklist
(`.agents/notes/requirements/ux.md` §1, §16) flips boxes only with
verification.

## Links

- Product: [PRD §2–§4](../../PRD.md); rules: [AGENTS.md](../../AGENTS.md);
  work list: [PLAN.md](../../PLAN.md)
- Decisions: [ADR-0024 stacking themes](../decisions/0024-stacking-themes-profiles.md),
  [ADR-0019 settings schema](../decisions/0019-settings-schema-custom-renderer.md)
- Plans: [language-pack-format](../plans/language-pack-format.md),
  [app-version-display](../plans/app-version-display.md)
- Requirements: [github.md](github.md),
  [vscode.md](vscode.md)
- Sibling contracts: [settings-theme.md](settings-theme.md),
  [shell.md](shell.md), [native-updates.md](native-updates.md)
