# Zed profile

Built-in `.data/resourcepacks/zed/profiles/` folder, same layer system as every profile
(layout/color/ui-icons/file-icons/context-menu/keybindings/video), no
profile special-case components — Zed's chrome is expressed as data
over the shared shell.

## Colours (exact hex)

From Zed's built-in `assets/themes/one/one.json` (One Dark / One
Light, alpha `ff` dropped):

- One Dark: editor `#282c33`, panel/tab-inactive `#2f343e`,
  title/status bar `#3b414d`, text `#c8ccd4`, muted `#838994`,
  accent `#74ade8`, editor foreground `#acb2be`, border variant
  `#363c46`, element hover `#363c46`, selected `#454a56`,
  syntax keyword `#b477cf`, string `#a1c181`, function/type
  `#73ade9`, property/tag `#d07277`, number `#bf956a`,
  comment `#5d636f`, plus the full terminal ANSI palette.
- One Light: editor `#fafafa`, panel `#ebebec`, title/status bar
  `#dcdcdd`, text `#383a41`, muted `#7e8087`, accent `#5c78e2`,
  syntax keyword `#a449ab`, string `#669f59`, function `#5b79e3`,
  property `#d3604f`, comment `#a2a3a7`, plus ANSI palette.

Both modes ship in the one color layer (`themeVars.dark/light`), so
the appearance toggle and auto-detect switch Zed Dark ↔ Light.

## Chrome as data

- No activity bar (`general.pinnedPlacement: hidden`), project panel
  left at 240px, flat tabs (active tab = editor background, inactive
  = panel background, 34px tab bar), 34px titlebar with window
  controls + sidebar toggle + window title, 28px status bar
  (git/problems left, panel/notifications right), straight main
  corners, rounded floating windows, Zed Sans / Zed Mono type stacks,
  15px UI + editor font, no minimap, breadcrumbs on, compact folders
  off, tree indent 12px.
- Keybindings: Zed defaults mapped onto existing command ids
  (mod+p file finder, mod+shift+p palette, mod+b left dock,
  mod+j bottom dock, ctrl+` terminal, mod+, settings,
  mod+k mod+s keymap, mod+k mod+t theme).

## Theme import

`parseZedTheme` (`packages/client/src/lib/theme-import/parse-zed-theme.ts`) imports
any Zed theme family JSON through Settings → Profiles, alongside
VS Code / Windows / Windows Terminal / iTerm2. Chrome, syntax and
ANSI colours map onto registered vars; the dark variant wins when a
family carries both (imported profiles carry one mode).
