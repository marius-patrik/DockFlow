# VS Code parity — editor options depth (§5)

Contract: general `editor.*` settings (theme-managed, profiles ship values
as layout data, no profile branches) resolved by the pure
`resolveEditorSettingsOptions` into Monaco options in `useMonacoOptions`,
so every Monaco surface inherits them.

Existing keys already cover font/ligatures, sticky scroll, bracket pairs,
guides, whitespace/control characters, cursor style/blink/smooth caret,
inlay hints, code lens, folding, links/colour decorators, hover delay,
parameter hints, quick suggestions/snippets, occurrences/selection
highlight, match brackets, format on type/paste, accessibility, inline
suggest, mouse-wheel zoom, fast scroll, multi-cursor modifier, find
seeding, minimap render-characters/max-column/autohide.

This slice adds the §5 remainder that Monaco supports natively:

- `editor.wordWrap`: boolean legacy values still resolve; canonical values
  are the VS Code enum `off|on|wordWrapColumn|bounded`, plus
  `editor.wordWrapColumn` (default 80) and `editor.wrappingIndent`
  (`none|same|indent|deepIndent`).
- `editor.lineNumbers`: `on|off|relative|interval` (zen-mode hiding wins).
- `editor.glyphMargin`, `editor.overviewRuler` (lanes + border),
  `editor.renderLineHighlight`: `none|gutter|line|all`.
- `editor.cursorWidth`: 0 = theme variable, positive = explicit px.
- `editor.minimapSide` (`right|left`), `editor.minimapScale`
  (0 = theme variable), `editor.minimapShowSlider` (`mouseover|always`).
- `editor.unicodeHighlightInvisible`,
  `editor.guidesBracketPairsHorizontal`,
  `editor.scrollBeyondLastColumn`, `editor.dragAndDrop`.

Junk values resolve to stock defaults. VS Code profile layout data carries
VS Code defaults (word wrap off, line numbers on, glyph margin on,
overview ruler on, minimap right/slider mouseover, wrapping indent same,
line highlight `line`).

Verification: unit tests on the resolver (enum/legacy/junk/clamps),
settings-defaults drift test, profile-identity grep clean.
