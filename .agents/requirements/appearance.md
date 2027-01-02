# Appearance — Settings app view requirements <!-- req:appearance-0001 -->

Status: done (PRD §5.23, §4). Appearance is not a panel: its sections <!-- req:appearance-0002 -->
and views live inside the one Settings app (`settings`,
[settings.md](settings.md)), enumerated in
`packages/lib/src/settings-app.ts`; the theme/profile editors live in
`plugins/appearance/`. Stacking profiles are built and verified
headless; data/profiles folder mirroring awaits a server restart on
the serving host.

## Purpose <!-- req:appearance-0003 -->

Every appearance setting in one place: theme, density, tabs, icons, <!-- req:appearance-0004 -->
motion, profiles and window rules — parametric and configurable
through general mechanisms, with palette and form factor as user
choices, never product doctrine.

## Behaviour <!-- req:appearance-0005 -->

- Sections/views inside Preferences: Layout and Appearance form <!-- req:appearance-0006 -->
  sections, Profiles & themes, Theme variables, Pinned panels,
  Window rules, and the Layout editor view (entering it enters shell
  layout edit mode).
- Parametric theming: a theme-variable registry across grouped <!-- req:appearance-0007 -->
  variables plus Shell, dark/light defaults, presets, import/export,
  and a colour picker everywhere colours are edited. Monaco, xterm,
  Mermaid and Dockview follow the variables; editor chrome, syntax
  and widgets derive from the shell palette plus per-profile editor
  variables.
- One uniform spacing token governs every gap; tab style chooses <!-- req:appearance-0008 -->
  shape only (pill/molded/filled/flat) and highlight style chooses
  the active indication (fill/bottom-line/top-line/side-line/border/
  dot/glow), applied UI-wide from one token.
- Density (compact/comfortable/spacious) scales rows, controls, <!-- req:appearance-0009 -->
  menus, tables and bars; the accent colour derives primary, ring,
  tints and selection. Three adjustable icon-size tokens; animated
  icons with reduced-motion support and an `appearance.animateIcons`
  toggle.
- Stacking themes and profiles: a profile is a resource pack of YAML <!-- req:appearance-0010 -->
  layers (languages/layouts/profiles/icons/themes); built-ins are
  Dockflow, VS Code (Dark/Light Modern), Claude, ChatGPT, macOS,
  Windows, Windows XP and Zed. Ordered stack editor, settings scoped
  per profile, folder/zip import-export, VS Code theme import, icon
  packs, mappings and custom SVG uploads.
- Window rules editor with match tester; pinned-panel placement. <!-- req:appearance-0011 -->
- Custom background/wallpaper: `appearance.wallpaper` selects none <!-- req:appearance-0012 -->
  (stock shell background), a bundled gradient (aurora, dunes,
  meadow, bloom, grid — CSS data, no image assets) or a custom image
  (`appearance.wallpaperCustom`: uploaded reference, image URL,
  small data URL, or a CSS gradient a profile ships as data).
  Fit (cover/contain/fill/tile), position, opacity, blur and a
  shell-background scrim are settings deriving the
  `--window-backdrop-*` theme variables; explicit theme-variable
  values win per variable. The image paints on the shell backdrop
  layer behind the main card and chrome (opacity/blur affect the
  wallpaper only), the scrim keeps chrome text readable, and
  Remove/reset returns to none. Uploads are processed server-side
  (validate, cap 3840×2160, strip metadata, WebP) into the blob
  store; the settings record keeps only the
  `/api/wallpaper/<sha256>` reference, so the choice persists per
  account and per profile like every appearance setting, and
  profile layers ship a wallpaper as data (Windows XP ships
  `meadow`). The settings reference is the blob's owner record:
  blob GC, when wired, counts `appearance.wallpaperCustom`
  references (including per-profile snapshots) as references.

## API / data <!-- req:appearance-0013 -->

- Values persist in the per-account settings record through the <!-- req:appearance-0014 -->
  `settings` router (`packages/server/src/settings.ts`), including the
  non-schema extras `appearance.themeVars` and
  `appearance.profileState`; localStorage mirror, newer copy wins,
  revisioned save queue with account-epoch guards.
- Profile folders mirror through the `profiles` router <!-- req:appearance-0015 -->
  (`packages/server/src/profiles.ts`): built-ins in `.data/resourcepacks/`,
  user packs in `.data/user-profiles/<userId>/<profileId>/` with
  layout/color/ui-icons/file-icons/context-menu/keybindings/video
  layers. The settings record is the sync source of truth; folders
  are real files the user can inspect, copy and drop in.
- Procedures auto-project as MCP tools, so agents restyle through <!-- req:appearance-0016 -->
  the same API as the UI.

## Configuration <!-- req:appearance-0017 -->

- `settings.yaml` Layout and Appearance sections (`appearance.*` and <!-- req:appearance-0018 -->
  the layout-placement keys): profiles set defaults as data, user
  choices override, switching profiles restores each profile's own
  values.
- Theme variables are the configuration surface for colour and <!-- req:appearance-0019 -->
  geometry; components consume variables, never literals.

## Invariants <!-- req:appearance-0020 -->

- Appearance settings live in the one Settings app only, enumerated <!-- req:appearance-0021 -->
  once in the canonical definition (`packages/lib/src/settings-app.ts`,
  gate-tested), never duplicated across panels.
- One setting or token applies identically on every surface it <!-- req:appearance-0022 -->
  governs; a style on only some surfaces, or a setting that changes
  nothing, is a bug.
- No profile special-case components or branches: every profile look <!-- req:appearance-0023 -->
  is layer data over general options usable by all profiles.
- Theme and responsiveness stay user choices across all profiles. <!-- req:appearance-0024 -->

## Verification <!-- req:appearance-0025 -->

- `.dev/scripts/theme-stack-smoke.ts`, `.dev/scripts/theme-var-usage.ts`, <!-- req:appearance-0026 -->
  `.dev/scripts/theme-drift.ts` and `.dev/scripts/settings-dead-keys.ts` check
  the registry, usage and live consumers; unit tests run under
  `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console; <!-- req:appearance-0027 -->
  UI changes carry screenshots across profiles.

## Links <!-- req:appearance-0028 -->

- PRD §4, §5.23: [`../../PRD.md`](../PRD.md) <!-- req:appearance-0029 -->
- Contracts: icon-size tokens above; motion in <!-- req:appearance-0030 -->
  [motion-and-focus.md](motion-and-focus.md); per-profile settings in
  [settings-theme.md](settings-theme.md); inheritance, icon packs and
  theme import in [styling-engine.md](styling-engine.md)
- Decisions: [`../decisions/0009-unified-chrome-spacing-token.md`](../decisions/0009-unified-chrome-spacing-token.md), <!-- req:appearance-0031 -->
  [`../decisions/0010-tab-shape-vs-highlight.md`](../decisions/0010-tab-shape-vs-highlight.md),
  [`../decisions/0024-stacking-themes-profiles.md`](../decisions/0024-stacking-themes-profiles.md),
  [`../decisions/0025-pinned-apps-placement.md`](../decisions/0025-pinned-apps-placement.md)
- Sibling contracts: [`settings.md`](settings.md), <!-- req:appearance-0032 -->
  [`layout.md`](layout.md)

## Icon size tokens — exact contract <!-- req:appearance-0033 -->

Dockflow UI icons use exactly three shared size tokens: <!-- req:appearance-0034 -->

<!-- req:appearance-0035 -->

| Token | Default | Use |
| --- | --- | --- |
| `--icon-size-sm` | `calc(var(--icon-size) * 0.875)` | dense rows, tab/search affordances | <!-- req:appearance-0043 -->
| `--icon-size` | `1rem` | default UI, file, panel and menu icons | <!-- req:appearance-0044 -->
| `--icon-size-lg` | `calc(var(--icon-size) * 1.25)` | activity bar, dock, empty states, prominent actions | <!-- req:appearance-0045 -->

`appearance.iconSize` (default 16, slider 12–24) sets the base token <!-- req:appearance-0036 -->
(`--icon-size` = `iconSize / 16` rem). Small and large derive from it
unless a profile layer or theme-editor override pins either token
directly. All three tokens are registered in the theme editor (Shape
group), so each remains adjustable without adding a surface-specific
size variable. Surface-specific icon-size variables are not part of
the contract: activity bar, search, tab controls, layout controls,
breadcrumbs, account chevron, empty-state and panel-menu icons
resolve through one of the three tokens.

Runtime bucketing — legacy utility and numeric sizes remain readable <!-- req:appearance-0037 -->
at call sites, but render through the three tokens:

- Tailwind `size-3.5` and smaller icon classes use `--icon-size-sm`; <!-- req:appearance-0038 -->
  `size-4` uses `--icon-size`; `size-5` and larger icon classes use
  `--icon-size-lg` (CSS bucket rules in `packages/client/src/index.css`;
  explicit `size-(--icon-size*)` token classes pass through).
- Numeric icon props use the same buckets: at most 14 is small, 15–17 <!-- req:appearance-0039 -->
  is base, 18 or more is large. New literal props use the canonical
  values 14, 16 or 20.
- Animated, static, panel, file, brand and custom SVG icons all <!-- req:appearance-0040 -->
  expose the same bucket behaviour. Dock magnification remains a
  transform of the whole dock button; the unmagnified glyph uses a
  shared token. Window-control glyphs remain proportional to their
  disc because they are chrome glyphs inside a fixed disc, not
  standalone UI icons.

Enforcement: `.dev/tests/unit/icon-size-tokens.test.ts` verifies that <!-- req:appearance-0041 -->
CSS and the theme registry expose exactly the three tokens, no
surface-specific icon-size variable returns in source or profiles,
icon tokens are never scaled with `calc()` at a call site, new
literal numeric icon sizes are canonical, and the CSS bucket rules
cover small, base and large classes. Vendor component libraries
(`hairline`, `react-bits`) are outside the source scan; Dockflow-owned
icon wrappers and surfaces are inside it.

Square icon buttons: an icon `Button` size (`icon-xs`, `icon-sm`, <!-- req:appearance-0046 -->
`icon`, `icon-lg`) is one token, `--square-button-size`, defaulting to
that size's density control height (`--density-control-height*`) so
density and touch scaling move both axes together; width, height,
min/max bounds, aspect ratio, flex behaviour and padding all derive
from it. Caller geometry — unprefixed, variant-prefixed, important,
arbitrary-property or inline style — is removed, so asymmetric
overrides cannot make it rectangular or shrink one axis in a chrome
row. A different square is requested through the one token
(`[--square-button-size:var(--chrome-element-height)]` or the same
custom property in style); a legacy square `size-*` class is honoured
as that token. Labelled sizes keep their rectangular form. Every
caller states icon-button geometry only through the token or the icon
size variant. Enforcement:
`.dev/tests/unit/button-square-geometry.test.ts`.

Profile inheritance, layer diff, icon packs and theme-file import: <!-- req:appearance-0042 -->
[styling-engine.md](styling-engine.md). Per-profile settings:
[settings-theme.md](settings-theme.md).
