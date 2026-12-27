# Slide slice 9 — Editing (Home) (§2.6)

Status: built (2026-12-27), merge-pending stacked on slice 8.
Parity 86 checked / 510 open. No new dependencies, no profile
special cases.

## Scope

PowerPoint Home §2.6 Editing:

- Find (Ctrl+F) with results navigation and highlighting on canvas.
- Replace (Ctrl+H): replace one, replace all, match case, whole word.
- Select: Select All (Ctrl+A, context-aware), Select Objects,
  Selection Pane (slice 8 pane, entry in Editing section).
- Undo multi-level with history dropdown (jump to any step), redo,
  Repeat (F4 / Ctrl+Y when nothing to redo).
- Spellcheck as-you-type underlines in the text editor (browser
  dictionary, UI language) with an on/off toggle.
- AutoCorrect: capitalise first letter of sentences, correct two
  initial capitals, capitalise day names, replace text as you type
  (built-in table + user entries), exceptions list, smart quotes,
  dashes, ellipsis, (c)/(r)/(tm) symbols.
- AutoFormat as you type: `- `/`* ` bullets, `1. ` numbering,
  fractions (1/2 → ½), ordinals (1st → 1ˢᵗ), hyperlink detection.
- Smart cut-and-paste spacing adjustment.
- Drag text move/copy between shapes, double-click word selection,
  triple-click paragraph selection in the text editor.

## Contract

`src/lib/slide-editing.ts` (pure, shared client/server):
`findSlideText(deck, query, options)` → matches with slide index,
shape id, field (`text` | `notes` | table cell), start/end, snippet;
`replaceSlideMatches(deck, query, replacement, options, only?)`
(match case / whole word; `only` = one match identity);
`selectAllShapeIds(slide, context)`, `selectObjectIds(slide)`;
`autoCorrectText(text, options)` → `{ text, changes }` with
`DEFAULT_AUTOCORRECT` options + `AUTOCORRECT_REPLACEMENTS` table;
`autoFormatLine(text)` → list kind + cleaned text;
`autoFormatText(text)` fractions/ordinals;
`detectHyperlink(text)`;
`smartPasteSpacing(before, pasted, after)` and
`smartCutSpacing(before, after)`;
`wordRangeAt(text, caret)`, `paragraphRangeAt(text, caret)`;
`highlightSegments(text, query, options)` for canvas `<mark>`.

Editing preferences (AutoCorrect toggles, user replacements,
exceptions, spellcheck) persist in localStorage
(`dockflow-slide-editing-prefs`), applied in the canvas text editor
on word boundaries so typing is never fought mid-word.

Server (auto-MCP): `presentations.findText`,
`presentations.replaceText` (one/all, match case / whole word),
`presentations.autoCorrect`, `presentations.editingCatalogue`.

Undo history carries labels; the Editing section lists past/future
steps and jumps. Repeat re-applies the last repeatable shape-format
patch (or duplicate) to the current selection.

Honest partials: spellcheck uses the browser dictionary (no custom
dictionary / ignore-all yet — Review §10); AutoFit as-you-type is
slice 7 paragraph AutoFit; ordinal superscript is unicode modifier
letters (no rich-text runs in the model).
