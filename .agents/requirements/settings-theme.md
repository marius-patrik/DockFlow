---
title: Settings and theme requirements
status: implemented, with profile folder mirroring partial
updated: 2026-12-29
---

# Settings and theme

Status: implemented. The schema-driven Preferences/Appearance system,
parametric theming, and stacking profiles are live (PRD §4, §5.23);
data/profiles folder mirroring awaits a server restart on the serving
host, and the declarative layout tree is backlog work.

## Purpose

Ultracustomizable is a feature: every visual and behavioural value is
user-configurable through one preferences system and theme registry,
applied consistently on every surface. Consistency means one
configurable system everywhere, not one fixed look; theme and
responsiveness are user choices.

## Behaviour and interfaces

- Appearance owns all appearance settings (layout and appearance,
  profiles and themes, theme variables, pinned panels, window rules,
  shell-layout editing); Preferences — the user-visible name for
  settings — owns everything else (general, labs, editor, workspace,
  terminal, browser, agent, document, diagram, database, keychain,
  clipboard, music, video, keybindings, context-menu, host-access,
  remote-servers, language-servers, history, JSON). The partition in
  `packages/client/src/lib/settings-surface.ts` is total and disjoint: no setting
  appears in both.
- The system is schema-driven from `settings.yaml` with a custom
  renderer, in-panel section navigation, a JSON view, a pinned editor,
  rebindable keybindings (including a VS Code-format keybindings.json
  editor), and lazy section loading so panels open instantly. Forms
  validate visibly: label, inline and summary errors, focus on the
  first invalid field.
- Parametric theming: a theme-variable registry across grouped
  variables plus Shell, dark/light defaults, presets, import/export,
  and a colour picker everywhere colours are edited. Monaco, xterm,
  Mermaid, and Dockview follow the variables; editor chrome and syntax
  derive from the shell palette plus per-profile editor variables.
  Density (compact/comfortable/spacious) scales rows, controls, menus,
  tables, and bars; the accent colour derives primary, ring, tints,
  and selection. Highlight, button, shadow, radius, and separator
  styles are single configurable systems.
- Stacking themes and profiles: a profile is a resource pack of YAML
  layers in `.data/resourcepacks/<pack>/` (languages, layouts,
  profiles, icons, themes). Built-in packs are Dockflow, VS Code
  (Dark/Light Modern), Claude, ChatGPT, macOS, Windows, Windows XP,
  and Zed. An ordered stack editor composes layers; settings are
  scoped per profile, so switching restores each profile's own
  settings and tweaks never leak between profiles. Folder/zip
  import-export, VS Code theme import, and icon packs, mappings, and
  custom SVG uploads round-trip through the same mechanism.
- Custom background/wallpaper is an Appearance setting family
  (`appearance.wallpaper*`): none, bundled gradients, or a custom
  image (server-processed upload in the blob store referenced from
  settings, image URL, small data URL, or profile-shipped CSS
  gradient), with fit/position/opacity/blur/scrim controls deriving
  the `--window-backdrop-*` theme variables (explicit theme values
  win per variable). The scrim token washes the shell background
  over the image for chrome-text contrast; reset returns to none.
  The keys are theme-managed, so profile layers ship wallpapers as
  data and switching profiles restores each profile's own.
- Context menus are fully customisable per target type
  (show/hide/rename/reorder/regroup, custom command/panel/file/URL/
  shell actions) through Preferences and the stackable
  `context-menu.yaml` resource-pack layer.

## Data and persistence

Settings persist in localStorage and Postgres per account, with the
newer copy winning on sign-in, through the revisioned save queue
(single-flight, coalescing, optimistic concurrency, account-epoch
guards). Per-profile snapshots are diffs against the stack base, kept
inside the same record so the mirror and server sync carry them
atomically. Dockflow-owned repo config and data are YAML;
tool-mandated JSON stays JSON.

## Configuration

This contract is the configuration system itself. Every setting has a
schema entry with a default, and profile layers set values as data —
a profile look that needs something new gets a general customisation
option usable by all profiles, never an `if (profile === …)` branch.
Motion (`appearance.motion`: system/full/reduced/off), animated icons
(`appearance.animateIcons`), icon sizes, spacing, and placements are
settings like any other; dead settings are bugs fixed in the same
change.

## Invariants and security

- One setting or token, applied identically on every surface; a style
  that changes only some surfaces is a defect.
- No profile, person, or assistant special cases anywhere in the
  system; per-install identity is configuration, not code.
- Imported packs and themes are data: they set values through the
  schema and registry, and unknown fields survive import/export
  losslessly.
- Settings are per account and per profile; switching account or
  profile restores exactly that scope's values.

## Verification

`bun run verify` gate-tests the Appearance/Preferences partition,
highlight and icon-size tokens, standards (theme and responsive
layout as user choices), dead settings, and the geometry probe per
built-in profile; UI changes carry screenshots across profiles and
themes. A setting is done only when changing it visibly changes every
surface it governs.

## Links

- Product: [PRD §3–§4, §5.23](../PRD.md); rules:
  [AGENTS.md](../AGENTS.md); work list: GitHub issues
- Decisions: [ADR-0019 settings schema](../decisions/0019-settings-schema-custom-renderer.md),
  [ADR-0024 stacking themes](../decisions/0024-stacking-themes-profiles.md),
  [ADR-0006 shadcn/Base UI](../decisions/0006-shadcn-base-ui.md),
  [ADR-0010 tab vs highlight](../decisions/0010-tab-shape-vs-highlight.md),
  [ADR-0034 text-safe foregrounds](../decisions/0034-verify-gate-text-safe-foregrounds.md)
- Plans: [settings-per-profile](../plans/settings-per-profile.md),
  [settings-cleanup](../plans/settings-cleanup.md),
  [styling-theme-import](../plans/styling-theme-import.md),
  [vscode.md §31.8](vscode.md#318-document-formats-built-cores)
  (theme-format remainder: issue #1590),
  [declarative-layout](../plans/declarative-layout.md)
- Sibling contracts: [shell.md](shell.md),
  [i18n-help.md](i18n-help.md), [quality-ci.md](quality-ci.md)
