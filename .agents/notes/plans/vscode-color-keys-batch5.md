# VS Code theme colour keys (§29 batch 5)

Contract: the §29 keys that already have a live consumer surface get
dedicated general theme vars, a `VSCODE_COLOR_MAP` entry pointing at
the dedicated var, and the exact Dark Modern value in the VS Code
profile colour layer. No profile branches, no new dependencies. Stock
defaults alias the vars/derivations they replace, so every other
profile keeps its current look; the Monaco palette reads the new vars
with the previous derivation as fallback.

The seven §29 keys left open after this batch
(`statusBar.debuggingBackground`, `statusBar.noFolderBackground`,
`debugToolBar.background`, `testing.iconPassed`,
`testing.iconFailed`, `chart.line`, `contrastBorder`) have no live
surface yet — there is no debug session, testing view, chart surface
or high-contrast mode to consume them — so they stay open until those
surfaces exist, per the colour-map rule (var + consumer first).

## Keys (key → dedicated var → consumer)

| Key | Var | Consumer |
|---|---|---|
| `inputOption.activeBackground` | `--input-option-active-background` | Monaco find-widget toggle (active) |
| `peekView.border` | `--peek-view-border` | Monaco peek view border |
| `peekViewEditor.background` | `--peek-view-editor-background` | Monaco peek editor |
| `peekViewResult.background` | `--peek-view-result-background` | Monaco peek result list |
| `merge.currentHeaderBackground` | `--merge-current-header-background` | Monaco merge editor, current header |
| `merge.incomingHeaderBackground` | `--merge-incoming-header-background` | Monaco merge editor, incoming header |
| `titleBar.inactiveBackground` | `--titlebar-inactive-background` | Shell title bar while the window is inactive |

Dark Modern values (VS Code profile, dark layer): input option active
`#0078d4`; peek border `#0078d4`, peek editor `#001f33`, peek result
`#252526`; merge current header `#367366`, incoming header `#395f8f`;
title bar inactive `#181818`. Where Dark Modern does not override a
key, the value is the VS Code dark registry default (peek editor,
merge headers).

`titleBar.inactiveBackground` needs a general window-activity signal:
`TitleBar` stamps `html[data-window-active]` from window focus/blur
(and `document.hasFocus()` on mount), and `index.css` paints
`[data-shell-titlebar]` with `--titlebar-inactive-background` while
inactive. The stock default aliases `--titlebar-background`, so the
inactive state is invisible until a profile sets a distinct value.

Each new var is registered in `packages/client/src/lib/theme-registry.ts` (Editor
group for the Monaco keys, Shell group for the title bar) with stock
dark/light defaults aliasing the replaced derivation, and declared in
`packages/client/src/index.css` dark + light blocks. The Monaco palette
(`packages/client/src/lib/monaco-theme-palette.ts`) exposes the six editor keys;
`build-monaco-widget-colors.ts` consumes the palette fields instead
of inline derivations for these keys. Registry labels follow the
existing plain-label convention of batches 2–4 (theme-editor metadata,
not i18n strings), so no locale keys change.

## Verification

`.dev/tests/unit/vscode-color-keys.test.ts` extended: every batch-5 key
maps to its dedicated var, the profile sets the exact Dark Modern
hex, every mapped var is declared in `index.css`, and a theme-import
fixture using batch-5 keys converts onto the dedicated vars. Biome
error-level clean on touched files; bun-build syntax check.
Parity 363 → 370 checked / 281 open (7 boxes).
