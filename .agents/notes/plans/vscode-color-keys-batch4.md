# VS Code theme colour keys (§29 batch 4)

Contract: the editor-surface §29 keys still open get dedicated general
theme vars, real Monaco consumers (the values `build-monaco-theme.ts` /
`build-monaco-widget-colors.ts` currently derive inline), a
`VSCODE_COLOR_MAP` entry pointing at the dedicated var, and the exact
Dark Modern value in the VS Code profile colour layer. No profile
branches, no new dependencies. Stock defaults alias the vars/derivations
they replace, so every other profile keeps its current look; the Monaco
palette reads the new vars with the previous derivation as fallback.

## Keys (key → dedicated var → consumer)

| Key | Var | Consumer |
|---|---|---|
| `editor.inactiveSelectionBackground` | `--editor-inactive-selection-background` | Monaco inactive selection |
| `editor.wordHighlightBackground` | `--editor-word-highlight-background` | Monaco word highlight |
| `editorWhitespace.foreground` | `--editor-whitespace-foreground` | Monaco whitespace glyphs |
| `editorIndentGuide.activeBackground1` | `--editor-indent-guide-active` | Monaco active indent guide |
| `editorBracketMatch.background` | `--editor-bracket-match-background` | Monaco bracket match |
| `editorBracketMatch.border` | `--editor-bracket-match-border` | Monaco bracket match border |
| `editorError.foreground` | `--editor-error-foreground` | Monaco error squiggle |
| `editorWarning.foreground` | `--editor-warning-foreground` | Monaco warning squiggle |
| `editorInfo.foreground` | `--editor-info-foreground` | Monaco info squiggle |
| `editorGutter.background` | `--editor-gutter-background` | Monaco gutter |
| `editorGutter.modifiedBackground` | `--editor-gutter-modified-background` | Monaco gutter modified bar |
| `editorGutter.addedBackground` | `--editor-gutter-added-background` | Monaco gutter added bar |
| `editorGutter.deletedBackground` | `--editor-gutter-deleted-background` | Monaco gutter deleted bar |
| `minimap.background` | `--editor-minimap-background` | Monaco minimap |
| `minimapSlider.background` | `--editor-minimap-slider-background` | Monaco minimap slider |
| `editorHoverWidget.background` | `--editor-hover-widget-background` | Monaco hover widget |
| `editorSuggestWidget.background` | `--editor-suggest-widget-background` | Monaco suggest widget |
| `editorSuggestWidget.selectedBackground` | `--editor-suggest-widget-selected-background` | Monaco suggest selected row |

Dark Modern values (VS Code profile, dark layer): inactive selection
`#3a3d41`; word highlight `#575757b8`; whitespace `#e3e4e229`; active
indent guide `#707070`; bracket match `#0064001a` / border `#888888`;
error `#f14c4c`, warning `#cca700`, info `#3794ff`; gutter `#1f1f1f`,
modified `#1b81a8`, added `#487e02`, deleted `#f14c4c`; minimap
`#1f1f1f`, minimap slider `#79797933`; hover/suggest widget `#252526`,
suggest selected `#04395e`.

Each new var is registered in `packages/client/src/lib/theme-registry.ts` (Editor group)
with stock dark/light defaults aliasing the replaced derivation, and
declared in `packages/client/src/index.css` dark + light blocks. The Monaco palette
(`packages/client/src/lib/monaco-theme-palette.ts`) exposes them; theme builders consume
the palette fields instead of inline derivations for these keys.

## Verification

`.dev/tests/unit/vscode-color-keys.test.ts` extended: every batch-4 key maps
to its dedicated var, the profile sets the exact Dark Modern hex, every
mapped var is declared in `index.css`, and a theme-import fixture using
batch-4 keys converts onto the dedicated vars. Biome error-level clean
on touched files; bun-build syntax check. Parity 345 → 363 checked /
288 open (18 boxes).
