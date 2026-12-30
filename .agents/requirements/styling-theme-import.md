# Styling: import macOS / Windows / VS Code theme files (§X)

Contract for the STYLING-ENGINE §X box "Import macOS/Windows/VS Code
theme files into layers". VS Code colour-theme JSON already imports as a
colour-only profile (`vscodeThemeProfile` in `packages/client/src/lib/theme-stack.ts`);
this slice adds the other two platforms' real theme files through the
same door, so every import lands as an ordinary user profile with one
`color` layer — no profile special cases, fully editable afterwards in
Settings → Theme, exportable as a profile zip.

## Formats

- **Windows `.theme`** (INI): `[Theme] DisplayName`, `[Control
  Panel\Colors]` classic colour names (`Window`, `WindowText`,
  `Hilight`, `HilightText`, `ActiveTitle`, `TitleText`, `Menu`,
  `MenuText`, `ButtonFace`, `ButtonText`, `GrayText`, `Background`,
  `Scrollbar`, `InactiveTitle`, …) as `R G B` triples, and
  `[VisualStyles] ColorizationColor` (`0xAARRGGBB`) as the accent.
  Dark/light is derived from the `Window` luminance.
- **Windows Terminal colour scheme** (JSON object with `name`,
  `background`, `foreground`, `cursorColor`, `selectionBackground` and
  the 16 ANSI colours `black`…`brightWhite`): maps onto terminal vars
  plus background/foreground/ring, so a terminal scheme recolours the
  whole shell coherently.
- **iTerm2 `.itermcolors`** (macOS, XML plist): `Ansi 0 Color` …
  `Ansi 15 Color`, `Background Color`, `Foreground Color`,
  `Cursor Color`, `Selection Color`, `Selected Text Color`,
  `Link Color`, each a dict of `Red/Green/Blue/Alpha Component`
  reals. Same mapping as Windows Terminal.

## Rules

- Parsers are pure, junk-tolerant, one function per file in
  `packages/client/src/lib/theme-import/`; unrecognised or colourless input returns
  `null` and the existing "No profile found" toast explains.
- Only registered theme vars are emitted; values are `#rrggbb`
  (`#rrggbbaa` when alpha < 1).
- `profileFromFiles` tries, in order: profile folder, VS Code theme,
  Zed theme family (JSON), Windows Terminal scheme (JSON),
  Windows `.theme`, iTerm2 plist —
  by content, not filename, so zip/folder/single-file all work.
- Settings → Profiles import button accepts `.theme` and
  `.itermcolors` beside `.zip`/`.json` and names all four formats.
- No new dependencies; no settings/schema changes.
