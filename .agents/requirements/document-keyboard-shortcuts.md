# Document requirements — keyboard shortcuts (Word parity §19) <!-- req:document-keyboard-shortcuts-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-keyboard-shortcuts-0002 -->
parity state and open clauses live in [document.md](document.md)
(§19 Keyboard shortcuts). No profile special cases.

Form follows function. <!-- req:document-keyboard-shortcuts-0003 -->

## Engine (`plugins/document/functions/keyboard-shortcuts.ts`, pure, server-usable) <!-- req:document-keyboard-shortcuts-0004 -->

- `DOCUMENT_SHORTCUTS`: catalogue of every Word §19 binding — id, <!-- req:document-keyboard-shortcuts-0005 -->
  category, label, Windows binding (`Ctrl+…`), command id. One entry
  per binding; grouped File / Editing / Formatting / Paragraph /
  Styles / Navigation / Selection / Insert / Fields / Tables /
  Outline / Review / View / Ribbon / Symbols.
- `normalizeBinding`: canonical modifier order Ctrl, Alt, Shift, key; <!-- req:document-keyboard-shortcuts-0006 -->
  `Cmd`/`Meta`/`Mod` fold to Ctrl so one catalogue serves both
  platforms.
- `macBinding`: Ctrl → Cmd, Alt → Option, Shift kept; F-keys unchanged. <!-- req:document-keyboard-shortcuts-0007 -->
- `bindingFromKeyboardEvent`: DOM event shape → canonical binding <!-- req:document-keyboard-shortcuts-0008 -->
  (code-based for letters/digits/punctuation, so layout-independent).
- Custom assignments per template: <!-- req:document-keyboard-shortcuts-0009 -->
  `Record<template, Record<shortcutId, binding | null>>` where null
  removes the binding. `assignShortcut` / `removeShortcut` /
  `resetShortcuts` are pure; `resolveAssignments` merges defaults +
  template overrides; `shortcutConflicts` reports bindings claimed by
  more than one command; serialize/deserialize round-trips JSON and
  drops unknown ids/bindings.
- `printKeyAssignments`: sorted `{ keys, command }` listing feeding <!-- req:document-keyboard-shortcuts-0010 -->
  the §18 print-what key-assignments output.
- `ribbonKeytips`: unique Alt keytip letter per ribbon tab/command <!-- req:document-keyboard-shortcuts-0011 -->
  label, first-free-letter allocation.
- `searchShortcuts`: label/category/binding substring search. <!-- req:document-keyboard-shortcuts-0012 -->

## Editor wiring (`WysiwygEditor`) <!-- req:document-keyboard-shortcuts-0013 -->

Existing bindings stay (TipTap Mod-B/I/U, sub/superscript, caps, <!-- req:document-keyboard-shortcuts-0014 -->
Ctrl+M indent, page break, F3/F4/F7/F8, fields F9/F11, Ctrl+K,
Ctrl+F/H/G, Ctrl+Alt+M, Ctrl+Shift+E, Ctrl+Shift+8, Alt+=).
Slice 19 adds the missing §19 handlers in the same keydown surface:
word/double underline, clear character/paragraph formatting,
grow/shrink font, alignment, hanging indent, line spacing, space
before, Normal/Heading/List styles, F5 Go To, Shift+F5 last-edit
Alignment defaults are shell-aware:
Word Mod+L/E/R/J in the native shell, Mod+Alt+Shift+L/E/R/J on the
web where Mod+L/J are browser-reserved; catalogue `webBinding` +
`defaultBinding(shortcut, shell)` is the general mechanism, user
overrides win in both shells, and Slide paragraph alignment shares
it via `paragraphAlignForKeyEvent`. First-run dictation language
seeds from app/browser preferred languages (`defaultDictationLanguage`).
cycle, Shift+F4 find next, column break, date/time/page fields,
footnote/endnote, index/TOA/TOC entry fields, table navigation,
outline promote/demote/move, view modes, non-breaking space/hyphen,
optional hyphen, em/en dash. Custom template assignments from the
shortcuts bar override defaults by command id.

## UI (`DocumentShortcutsBar`) <!-- req:document-keyboard-shortcuts-0015 -->

Searchable catalogue, capture-to-assign, remove, reset (per template), <!-- req:document-keyboard-shortcuts-0016 -->
conflict badges, mac equivalents shown, print-assignments listing.
Opened from the Document toolbar; assignments persist in
localStorage per template name.

## Verification <!-- req:document-keyboard-shortcuts-0017 -->

Unit tests for catalogue coverage (every §19 box represented), <!-- req:document-keyboard-shortcuts-0018 -->
normalization/mac mapping, event binding, assign/remove/reset,
conflicts, print listing, keytips. Scoped biome + unit run; full
Verify after landing drain per the maintainer.
# Document keyboard shortcuts (Word parity §19) — contract <!-- req:document-keyboard-shortcuts-0019 -->
Canonical catalogue: `plugins/document/functions/keyboard-shortcuts.ts` — every §19 <!-- req:document-keyboard-shortcuts-0020 -->
command as data `{id, category, binding, labels{en,cs,sk}, native}`.
Ids are `document.<slug>`; bindings use the shell registry format
(`mod+shift+w`, `f12`, `alt+f4`) where `mod` is Ctrl on Windows/Linux
and Cmd on macOS, so one catalogue serves both platforms and
`formatShortcutBinding(binding, platform)` renders the platform label.
Adjustability: commands register in the shell keybinding registry
(`packages/client/src/lib/keybindings.ts`) without handlers, so Settings → Keybindings
lists, rebinds, removes and resets them through
`keybindings.overrides` with its conflict detection. The editor owns
dispatch: a capture-phase keydown listener on the editor DOM resolves
the pressed binding against catalogue + overrides + the active
template layer and runs the command, stopping propagation so Tiptap
keymaps and shell commands never double-fire. `native` commands
(arrows, Home/End, clipboard, Tab in tables, …) keep the browser/
Tiptap behaviour while their binding is the Word default and are
dispatched by the editor only when rebound.
Per-template layer: `localStorage dockflow-document-shortcut-templates`
holds `{active, templates: {name: {commandId: binding}}}`; the active
template's assignments merge over the settings overrides. Empty-string
binding = removed. The Shortcuts bar (`DocumentShortcutsBar`) is the
Word "Customize Keyboard" dialog equivalent: search, category filter,
capture-to-assign, remove, reset one/all, conflict warning with
steal-or-keep resolution, template picker, Windows/macOS label toggle,
ribbon keytip preview, and print key assignments.
Ribbon keytips: `keytipsFor(labels)` assigns each ribbon tab/command a
unique keytip sequence; Alt in the editor toggles the keytip overlay
state consumed by the toolbar, F6 cycles panes, Ctrl+F1 collapses the
ribbon (toolbar visibility setting).

## Command registry dispatch <!-- req:document-keyboard-shortcuts-0021 -->

Every catalogue command registers in the central keybinding registry <!-- req:document-keyboard-shortcuts-0022 -->
with a handler while the WYSIWYG editor is mounted, so palette and
omnibar runs dispatch through the same editor action switch as the
capture-phase keydown listener (128 switch cases plus the three
line-spacing slugs). The registry binding is gated on the editor being
focused, so the global listener never steals the key from another
panel or input; inside the editor, native rows keep browser/Tiptap
behaviour at their Word default binding and dispatch through the
catalogue only when rebound. The commands inventory Handler column
states this per command.
