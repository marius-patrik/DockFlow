# Appearance — panel requirements

Status: done (PRD §5.23, §4). Panel id `appearance`, component
`packages/client/src/panels/AppearancePanel.tsx` (the settings surface
`appearance`). Stacking profiles are built and verified headless;
data/profiles folder mirroring awaits a server restart on the
serving host.

## Purpose

Every appearance setting in one place: theme, density, tabs, icons,
motion, profiles and window rules — parametric and configurable
through general mechanisms, with palette and form factor as user
choices, never product doctrine.

## Behaviour

- Sections: Layout and Appearance form sections, Profiles & themes,
  Theme variables, Pinned panels, Window rules, and shell-layout
  editing (the nav entry enters layout edit mode).
- Parametric theming: a theme-variable registry across grouped
  variables plus Shell, dark/light defaults, presets, import/export,
  and a colour picker everywhere colours are edited. Monaco, xterm,
  Mermaid and Dockview follow the variables; editor chrome, syntax
  and widgets derive from the shell palette plus per-profile editor
  variables.
- One uniform spacing token governs every gap; tab style chooses
  shape only (pill/molded/filled/flat) and highlight style chooses
  the active indication (fill/bottom-line/top-line/side-line/border/
  dot/glow), applied UI-wide from one token.
- Density (compact/comfortable/spacious) scales rows, controls,
  menus, tables and bars; the accent colour derives primary, ring,
  tints and selection. Three adjustable icon-size tokens; animated
  icons with reduced-motion support and an `appearance.animateIcons`
  toggle.
- Stacking themes and profiles: a profile is a resource pack of YAML
  layers (languages/layouts/profiles/icons/themes); built-ins are
  Dockflow, VS Code (Dark/Light Modern), Claude, ChatGPT, macOS,
  Windows, Windows XP and Zed. Ordered stack editor, settings scoped
  per profile, folder/zip import-export, VS Code theme import, icon
  packs, mappings and custom SVG uploads.
- Window rules editor with match tester; pinned-panel placement.

## API / data

- Values persist in the per-account settings record through the
  `settings` router (`packages/server/src/settings.ts`), including the
  non-schema extras `appearance.themeVars` and
  `appearance.profileState`; localStorage mirror, newer copy wins,
  revisioned save queue with account-epoch guards.
- Profile folders mirror through the `profiles` router
  (`packages/server/src/profiles.ts`): built-ins in `.data/resourcepacks/`,
  user packs in `.data/user-profiles/<userId>/<profileId>/` with
  layout/color/ui-icons/file-icons/context-menu/keybindings/video
  layers. The settings record is the sync source of truth; folders
  are real files the user can inspect, copy and drop in.
- Procedures auto-project as MCP tools, so agents restyle through
  the same API as the UI.

## Configuration

- `settings.yaml` Layout and Appearance sections (`appearance.*` and
  the layout-placement keys): profiles set defaults as data, user
  choices override, switching profiles restores each profile's own
  values.
- Theme variables are the configuration surface for colour and
  geometry; components consume variables, never literals.

## Invariants

- The Appearance/Preferences partition is total and disjoint
  (`packages/client/src/lib/settings-surface.ts`, gate-tested): appearance settings
  live here only, never duplicated in Preferences.
- One setting or token applies identically on every surface it
  governs; a style on only some surfaces, or a setting that changes
  nothing, is a bug.
- No profile special-case components or branches: every profile look
  is layer data over general options usable by all profiles.
- Theme and responsiveness stay user choices across all profiles.

## Verification

- `.dev/scripts/theme-stack-smoke.ts`, `.dev/scripts/theme-var-usage.ts`,
  `.dev/scripts/theme-drift.ts` and `.dev/scripts/settings-dead-keys.ts` check
  the registry, usage and live consumers; unit tests run under
  `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console;
  UI changes carry screenshots across profiles.

## Links

- PRD §4, §5.23: [`../../PRD.md`](../../PRD.md)
- Plans: [`../plans/settings-per-profile.md`](../plans/settings-per-profile.md),
  [`../plans/icon-size-tokens.md`](../plans/icon-size-tokens.md),
  [`../plans/motion-and-focus.md`](../plans/motion-and-focus.md),
  [`../plans/styling-profile-inheritance.md`](../plans/styling-profile-inheritance.md),
  [`../plans/styling-theme-import.md`](../plans/styling-theme-import.md)
- Decisions: [`../decisions/0009-unified-chrome-spacing-token.md`](../decisions/0009-unified-chrome-spacing-token.md),
  [`../decisions/0010-tab-shape-vs-highlight.md`](../decisions/0010-tab-shape-vs-highlight.md),
  [`../decisions/0024-stacking-themes-profiles.md`](../decisions/0024-stacking-themes-profiles.md),
  [`../decisions/0025-pinned-apps-placement.md`](../decisions/0025-pinned-apps-placement.md)
- Sibling contracts: [`settings.md`](settings.md),
  [`layout.md`](layout.md)
