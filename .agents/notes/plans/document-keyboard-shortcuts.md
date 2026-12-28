# Document keyboard shortcuts (Word parity §19)

Contract for slice 19. Form follows function.

## Engine (`src/lib/document/keyboard-shortcuts.ts`, pure, server-usable)

- `DOCUMENT_SHORTCUTS`: catalogue of every Word §19 binding — id,
  category, label, Windows binding (`Ctrl+…`), command id. One entry
  per binding; grouped File / Editing / Formatting / Paragraph /
  Styles / Navigation / Selection / Insert / Fields / Tables /
  Outline / Review / View / Ribbon / Symbols.
- `normalizeBinding`: canonical modifier order Ctrl, Alt, Shift, key;
  `Cmd`/`Meta`/`Mod` fold to Ctrl so one catalogue serves both
  platforms.
- `macBinding`: Ctrl → Cmd, Alt → Option, Shift kept; F-keys unchanged.
- `bindingFromKeyboardEvent`: DOM event shape → canonical binding
  (code-based for letters/digits/punctuation, so layout-independent).
- Custom assignments per template:
  `Record<template, Record<shortcutId, binding | null>>` where null
  removes the binding. `assignShortcut` / `removeShortcut` /
  `resetShortcuts` are pure; `resolveAssignments` merges defaults +
  template overrides; `shortcutConflicts` reports bindings claimed by
  more than one command; serialize/deserialize round-trips JSON and
  drops unknown ids/bindings.
- `printKeyAssignments`: sorted `{ keys, command }` listing feeding
  the §18 print-what key-assignments output.
- `ribbonKeytips`: unique Alt keytip letter per ribbon tab/command
  label, first-free-letter allocation.
- `searchShortcuts`: label/category/binding substring search.

## Editor wiring (`WysiwygEditor`)

Existing bindings stay (TipTap Mod-B/I/U, sub/superscript, caps,
Ctrl+M indent, page break, F3/F4/F7/F8, fields F9/F11, Ctrl+K,
Ctrl+F/H/G, Ctrl+Alt+M, Ctrl+Shift+E, Ctrl+Shift+8, Alt+=).
Slice 19 adds the missing §19 handlers in the same keydown surface:
word/double underline, clear character/paragraph formatting,
grow/shrink font, alignment, hanging indent, line spacing, space
before, Normal/Heading/List styles, F5 Go To, Shift+F5 last-edit
cycle, Shift+F4 find next, column break, date/time/page fields,
footnote/endnote, index/TOA/TOC entry fields, table navigation,
outline promote/demote/move, view modes, non-breaking space/hyphen,
optional hyphen, em/en dash. Custom template assignments from the
shortcuts bar override defaults by command id.

## UI (`DocumentShortcutsBar`)

Searchable catalogue, capture-to-assign, remove, reset (per template),
conflict badges, mac equivalents shown, print-assignments listing.
Opened from the Document toolbar; assignments persist in
localStorage per template name.

## Verification

Unit tests for catalogue coverage (every §19 box represented),
normalization/mac mapping, event binding, assign/remove/reset,
conflicts, print listing, keytips. Scoped biome + unit run; full
Verify after landing drain per Patrik.
