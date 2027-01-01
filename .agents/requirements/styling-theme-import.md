# Styling: import macOS / Windows / VS Code theme files (§X) <!-- req:styling-theme-import-0001 -->

Preserved contract detail (former plan: styling-theme-import.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:styling-theme-import-0002 -->

Contract for the STYLING-ENGINE §X box "Import macOS/Windows/VS Code <!-- req:styling-theme-import-0003 -->
theme files into layers". VS Code colour-theme JSON already imports as a
colour-only profile (`vscodeThemeProfile` in `packages/client/src/lib/theme-stack.ts`);
this slice adds the other two platforms' real theme files through the
same door, so every import lands as an ordinary user profile with one
`color` layer — no profile special cases, fully editable afterwards in
Settings → Theme, exportable as a profile zip.

## Formats <!-- req:styling-theme-import-0004 -->

- **Windows `.theme`** (INI): `[Theme] DisplayName`, `[Control <!-- req:styling-theme-import-0005 -->
  Panel\Colors]` classic colour names (`Window`, `WindowText`,
  `Hilight`, `HilightText`, `ActiveTitle`, `TitleText`, `Menu`,
  `MenuText`, `ButtonFace`, `ButtonText`, `GrayText`, `Background`,
  `Scrollbar`, `InactiveTitle`, …) as `R G B` triples, and
  `[VisualStyles] ColorizationColor` (`0xAARRGGBB`) as the accent.
  Dark/light is derived from the `Window` luminance.
- **Windows Terminal colour scheme** (JSON object with `name`, <!-- req:styling-theme-import-0006 -->
  `background`, `foreground`, `cursorColor`, `selectionBackground` and
  the 16 ANSI colours `black`…`brightWhite`): maps onto terminal vars
  plus background/foreground/ring, so a terminal scheme recolours the
  whole shell coherently.
- **iTerm2 `.itermcolors`** (macOS, XML plist): `Ansi 0 Color` … <!-- req:styling-theme-import-0007 -->
  `Ansi 15 Color`, `Background Color`, `Foreground Color`,
  `Cursor Color`, `Selection Color`, `Selected Text Color`,
  `Link Color`, each a dict of `Red/Green/Blue/Alpha Component`
  reals. Same mapping as Windows Terminal.

## Rules <!-- req:styling-theme-import-0008 -->

- Parsers are pure, junk-tolerant, one function per file in <!-- req:styling-theme-import-0009 -->
  `packages/client/src/lib/theme-import/`; unrecognised or colourless input returns
  `null` and the existing "No profile found" toast explains.
- Only registered theme vars are emitted; values are `#rrggbb` <!-- req:styling-theme-import-0010 -->
  (`#rrggbbaa` when alpha < 1).
- `profileFromFiles` tries, in order: profile folder, VS Code theme, <!-- req:styling-theme-import-0011 -->
  Zed theme family (JSON), Windows Terminal scheme (JSON),
  Windows `.theme`, iTerm2 plist —
  by content, not filename, so zip/folder/single-file all work.
- Settings → Profiles import button accepts `.theme` and <!-- req:styling-theme-import-0012 -->
  `.itermcolors` beside `.zip`/`.json` and names all four formats.
- No new dependencies; no settings/schema changes. <!-- req:styling-theme-import-0013 -->
