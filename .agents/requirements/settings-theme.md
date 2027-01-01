---
title: Settings and theme requirements
status: implemented, with profile folder mirroring partial
updated: 2026-12-29
# req:settings-theme-0001
---

# Settings and theme <!-- req:settings-theme-0002 -->

Status: implemented. The schema-driven one-Settings-app (Preferences) system, <!-- req:settings-theme-0003 -->
parametric theming, and stacking profiles are live (PRD §4, §5.23);
data/profiles folder mirroring awaits a server restart on the serving
host. The declarative layout tree (schema, renderer,
profiles-as-trees, shell rendering) is implemented; detail in
[layout.md](layout.md).

## Purpose <!-- req:settings-theme-0004 -->

Ultracustomizable is a feature: every visual and behavioural value is <!-- req:settings-theme-0005 -->
user-configurable through one preferences system and theme registry,
applied consistently on every surface. Consistency means one
configurable system everywhere, not one fixed look; theme and
responsiveness are user choices.

## Behaviour and interfaces <!-- req:settings-theme-0006 -->

- One Settings app owns every setting: Preferences — the user-visible <!-- req:settings-theme-0007 -->
  name for settings — is the only registered settings panel, and the
  appearance settings (layout and appearance sections, profiles and
  themes, theme variables, pinned panels, window rules, shell-layout
  editing) are sections and views inside it alongside everything else
  (general, labs, editor, workspace, terminal, browser, agent,
  document, diagram, database, keychain, clipboard, music, video,
  keybindings, context-menu, host-access, remote-servers,
  language-servers, history, JSON). There is no Appearance/Preferences
  partition: search covers every section, and the canonical app
  definition in `packages/lib/src/settings-app.ts` enumerates its
  views once for navigation, menus and deep links.
- The system is schema-driven from `settings.yaml` with a custom <!-- req:settings-theme-0008 -->
  renderer, in-panel section navigation, a JSON view, a pinned editor,
  rebindable keybindings (including a VS Code-format keybindings.json
  editor), and lazy section loading so panels open instantly. Forms
  validate visibly: label, inline and summary errors, focus on the
  first invalid field.
- Parametric theming: a theme-variable registry across grouped <!-- req:settings-theme-0009 -->
  variables plus Shell, dark/light defaults, presets, import/export,
  and a colour picker everywhere colours are edited. Monaco, xterm,
  Mermaid, and Dockview follow the variables; editor chrome and syntax
  derive from the shell palette plus per-profile editor variables.
  Density (compact/comfortable/spacious) scales rows, controls, menus,
  tables, and bars; the accent colour derives primary, ring, tints,
  and selection. Highlight, button, shadow, radius, and separator
  styles are single configurable systems.
- Stacking themes and profiles: a profile is a resource pack of YAML <!-- req:settings-theme-0010 -->
  layers in `.data/resourcepacks/<pack>/` (languages, layouts,
  profiles, icons, themes). Built-in packs are Dockflow, VS Code
  (Dark/Light Modern), Claude, ChatGPT, macOS, Windows, Windows XP,
  and Zed. An ordered stack editor composes layers; settings are
  scoped per profile, so switching restores each profile's own
  settings and tweaks never leak between profiles. Folder/zip
  import-export, VS Code theme import, and icon packs, mappings, and
  custom SVG uploads round-trip through the same mechanism.
- Custom background/wallpaper is an Appearance setting family <!-- req:settings-theme-0011 -->
  (`appearance.wallpaper*`): none, bundled gradients, or a custom
  image (server-processed upload in the blob store referenced from
  settings, image URL, small data URL, or profile-shipped CSS
  gradient), with fit/position/opacity/blur/scrim controls deriving
  the `--window-backdrop-*` theme variables (explicit theme values
  win per variable). The scrim token washes the shell background
  over the image for chrome-text contrast; reset returns to none.
  The keys are theme-managed, so profile layers ship wallpapers as
  data and switching profiles restores each profile's own.
- Context menus are fully customisable per target type <!-- req:settings-theme-0012 -->
  (show/hide/rename/reorder/regroup, custom command/panel/file/URL/
  shell actions) through Preferences and the stackable
  `context-menu.yaml` resource-pack layer.

## Data and persistence <!-- req:settings-theme-0013 -->

Settings persist in localStorage and Postgres per account, with the <!-- req:settings-theme-0014 -->
newer copy winning on sign-in, through the revisioned save queue
(single-flight, coalescing, optimistic concurrency, account-epoch
guards). Per-profile snapshots are diffs against the stack base, kept
inside the same record so the mirror and server sync carry them
atomically. Dockflow-owned repo config and data are YAML;
tool-mandated JSON stays JSON.

## Configuration <!-- req:settings-theme-0015 -->

This contract is the configuration system itself. Every setting has a <!-- req:settings-theme-0016 -->
schema entry with a default, and profile layers set values as data —
a profile look that needs something new gets a general customisation
option usable by all profiles, never an `if (profile === …)` branch.
Motion (`appearance.motion`: system/full/reduced/off), animated icons
(`appearance.animateIcons`), icon sizes, spacing, and placements are
settings like any other; dead settings are bugs fixed in the same
change.

## Invariants and security <!-- req:settings-theme-0017 -->

- One setting or token, applied identically on every surface; a style <!-- req:settings-theme-0018 -->
  that changes only some surfaces is a defect.
- No profile, person, or assistant special cases anywhere in the <!-- req:settings-theme-0019 -->
  system; per-install identity is configuration, not code.
- Imported packs and themes are data: they set values through the <!-- req:settings-theme-0020 -->
  schema and registry, and unknown fields survive import/export
  losslessly.
- Settings are per account and per profile; switching account or <!-- req:settings-theme-0021 -->
  profile restores exactly that scope's values.

## Verification <!-- req:settings-theme-0022 -->

`bun run verify` gate-tests the one Settings app, <!-- req:settings-theme-0023 -->
with no separate Appearance panel or Layout editor app,
highlight and icon-size tokens, standards (theme and responsive
layout as user choices), dead settings, and the geometry probe per
built-in profile; UI changes carry screenshots across profiles and
themes. A setting is done only when changing it visibly changes every
surface it governs.

## Links <!-- req:settings-theme-0024 -->

- Product: [PRD §3–§4, §5.23](../PRD.md); rules: <!-- req:settings-theme-0025 -->
  [AGENTS.md](../AGENTS.md); work list: GitHub issues
- Decisions: [ADR-0019 settings schema](../decisions/0019-settings-schema-custom-renderer.md), <!-- req:settings-theme-0026 -->
  [ADR-0024 stacking themes](../decisions/0024-stacking-themes-profiles.md),
  [ADR-0006 shadcn/Base UI](../decisions/0006-shadcn-base-ui.md),
  [ADR-0010 tab vs highlight](../decisions/0010-tab-shape-vs-highlight.md),
  [ADR-0034 text-safe foregrounds](../decisions/0034-verify-gate-text-safe-foregrounds.md)
- Contracts: per-profile scoping above; dangerous settings and <!-- req:settings-theme-0027 -->
  aliases in [settings.md](settings.md); theme import in
  [styling-engine.md](styling-engine.md); declarative layout in
  [layout.md](layout.md)
- Plans: [settings-per-profile](../plans/settings-per-profile.md), <!-- req:settings-theme-0029 -->
  [settings-cleanup](../plans/settings-cleanup.md),
  [styling-theme-import](../plans/styling-theme-import.md),
  [vscode-theme-format](../plans/vscode-theme-format.md),
  [vscode.md §31.8](vscode.md#318-document-formats-built-cores)
  (theme-format remainder: issue #1590),
  [declarative-layout](../plans/declarative-layout.md)
- Sibling contracts: [shell.md](shell.md), <!-- req:settings-theme-0028 -->
  [i18n-help.md](i18n-help.md), [quality-ci.md](quality-ci.md)

## Settings scoped per profile — exact contract <!-- req:settings-theme-0030 -->

Switching profile restores that profile's settings; tweaks made in <!-- req:settings-theme-0031 -->
one profile never leak into another. The mechanism is keyed by
profile id only and works for built-in, user and imported profiles
alike.

- Live values stay one flat record (`SettingsValues`); every consumer <!-- req:settings-theme-0032 -->
  (`useSetting`, `applySettings`, Settings form) reads the active
  profile's values.
- `ProfileState` (stored under `appearance.profileState` in the same <!-- req:settings-theme-0033 -->
  record, so the localStorage mirror + Postgres `user_settings` sync
  carry it atomically with the values) holds
  `settingsByProfile: Record<bucketId, SettingsSnapshot>`.
- Bucket id is the active profile id, or `__no_profile__` for the <!-- req:settings-theme-0034 -->
  custom/cleared stack. Stack edits (reorder/enable/add/remove
  layers) are edits within the active profile and keep its bucket;
  clearing the stack switches to the `__no_profile__` bucket.
- A snapshot is a diff: theme-managed keys differing from the stack <!-- req:settings-theme-0035 -->
  base (a tweak equal to the schema default still differs from the
  profile), other schema keys differing from `settings.yaml`
  defaults, plus every non-schema extra present in the live record
  (pinned panels, keybinding overrides, shell layout, icon mappings,
  custom icons, context menu, theme vars, future extras), excluding
  `appearance.profileState` itself and the pinned-panels migration
  marker. Diff form keeps the record small against the server's
  256 KB settings cap.
- Profile switch (`profileActivationPatch`, or `stackPatch` with a <!-- req:settings-theme-0036 -->
  changed active id) is one atomic patch: (1) capture the live values
  as the outgoing bucket's snapshot; (2) reset schema keys to defaults
  and extras to their empty defaults (`general.pinnedPanels` to the
  default pinned list, `general.shellLayout` to `null`,
  mappings/overrides to `{}`, custom icons to `[]`); (3) first visit
  to a bucket (no snapshot) inherits the current non-theme-managed
  values (language, autosave, keybindings, …) so account preferences
  carry in once, while theme-managed keys come from the profile
  alone; (4) apply the resolved theme stack; (5) apply the target
  bucket's snapshot on top when one exists. `base` in the new profile
  state is the resolved stack, so `resolveThemedValues` keeps deriving
  user overrides as diff-vs-base.
- Reapplying the active profile and editing its stack preserve live <!-- req:settings-theme-0037 -->
  tweaks (no bucket switch, no snapshot restore). Duplicate profile
  copies its settings bucket; save-current-as-profile seeds the new
  profile's bucket from the live values; deleting a user profile
  deletes its bucket; importing over an existing id keeps that id's
  bucket.
- Migration from global: a legacy record with a profile state but no <!-- req:settings-theme-0038 -->
  `settingsByProfile` seeds the active bucket from the current global
  values on first load (`mergeWithDefaults`, which every load path —
  localStorage, server merge, apply — passes through); the next save
  persists the migrated record. Records with no profile state seed on
  the first profile switch instead (capture step above).
- Settings UI indicates scope: the Settings panel header names the <!-- req:settings-theme-0039 -->
  active profile ("Settings for VS Code profile — switching profiles
  restores each profile's own settings"), the Profiles editor says the
  same where profiles are applied, and profile cards show `modified`
  when the live stack diverges from the profile's manifest stack.
- Verification: `.dev/tests/unit/theme-stack.test.ts` (switch away <!-- req:settings-theme-0040 -->
  and back restores tweaks per profile — managed, non-managed and
  extras; first visit inherits non-managed only; legacy migration
  seeds the active bucket; clear-stack round-trips through
  `__no_profile__`; snapshot diff form; parse drops malformed
  buckets) and `.dev/scripts/theme-stack-smoke.ts` end to end. A user
  tweak survives a profile switch by being restored when switching
  back; the other profile shows its own value in between.

Theme-file import detail: [styling-engine.md](styling-engine.md). <!-- req:settings-theme-0041 -->
Declarative layout detail: [layout.md](layout.md).
