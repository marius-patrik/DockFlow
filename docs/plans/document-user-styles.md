# Document user styles — contract

Status: landed 2026-12-27 (Word parity §2 Styles remainder, 67→74 checked).

## Model

- A style is data (`DocumentStyle` in `src/lib/document/styles.ts`):
  id, name, kind (paragraph|character), basedOn, next, quickStyle,
  recommended, textAlign, paragraph partial, character partial, plus
  `shortcut` (e.g. `Mod-Alt-5`), `hidden` (restricted from gallery
  and pane), `priority` (recommended order), `custom` (user-defined
  or a user override of a built-in).
- Built-ins ship in code and are never mutated. A user entry with a
  built-in id overrides it in the merged catalogue; deleting the
  override restores the built-in (Word "reset to default").
- New styles get `user-<slug>-<suffix>` ids. Unknown ids never
  render; `user-*` ids survive HTML round-trips so a document keeps
  its style references before its definitions load.

## Persistence

- Custom styles live with the document: `DocumentStateData.styles`,
  localStorage mirror + Postgres `document_states.settings.styles`
  (server zod-bounded, max 200 entries, each entry normalised by
  `normalizeCustomStyles` on read — junk is dropped, never trusted).
- Typst: `document.typst.serialize` takes `styles`; used custom
  styles emit `#dockflow-style-<id>` definitions plus a
  `// dockflow-styles: <json>` marker carrying the definitions.
  `document.typst.parse` returns them as `styles`, so a
  serialize→parse round-trip keeps user styles intact.
- Organizer: export/import is a JSON file
  `{ "version": 1, "styles": [...] }`; import merges by id.

## Rendering

- Built-in styles render as inline CSS from the extension (existing
  behaviour, carries through HTML/pandoc export). Custom styles
  render from a generated stylesheet (`customStyleCssRules`) keyed
  on `data-style-id` / `data-character-style`, so editing a
  definition restyles the document live without rewriting nodes;
  direct formatting (inline) wins per property over a user style,
  matching the Word cascade. A built-in override's rule is
  `!important` so it beats the stale built-in inline CSS (direct
  formatting on an overridden built-in is the one cascade exception).

## Surfaces

- Styles pane (Document sidebar): inspector readout (paragraph
  style, character style, direct formatting), create-from-selection,
  modify (name, based-on, following style, font size, bold/italic/
  underline, alignment, spacing, shortcut, gallery/recommended/
  hidden flags), update-to-match-selection, delete/reset, reorder
  (priority), organizer export/import.
- Reveal formatting: Shift+F1 in the editor opens the Styles pane
  with the inspector for the current selection.
- Style shortcuts: a style's `shortcut` applies it from the editor
  (Mod = Ctrl/Cmd), alongside the built-in Word shortcuts.
