# Search editors + search colours (VS Code parity §10 remainder)

Contract for the last two §10 boxes. General Dockflow capability, usable
by every profile; the VS Code profile only supplies data (colour layer,
keymap, settings defaults).

## Search editor

- Dynamic panel id `search:<id>`, component `search-editor`, opened by
  `openSearchEditor(spec?)` (`packages/client/src/lib/layout.ts`), the Search view
  "Open in search editor" action, and the `search.open-editor` command
  (VS Code alias `search.action.openNewEditor`).
- Spec (`SearchEditorSpec`, pure `lib/workspace-search/`): query,
  caseSensitive, wholeWord, regex, include, exclude, contextLines
  (0-10). Travels in Dockview params (layout persistence) and mirrors
  to localStorage per panel id so edits survive reload.
- Panel content: query + toggles, include/exclude, context-lines
  number, rerun, summary; grouped highlighted results with context
  lines; click opens the file at the line with the match highlighted.
  No in-panel toolbar (controls are panel content, like the Search
  view inputs).
- Settings (theme-managed): `search.searchEditor.defaultNumberOfContextLines`
  (default 1) seeds new editors opened without a spec.

## Context lines (server)

- `WorkspaceSearchOptions.contextLines` (0-10, zod-bounded) on
  `files.search`; auto-MCP like every procedure. Results gain
  `contextBefore` / `contextAfter: { line, preview }[]`.
- Local: ripgrep `--json -C n`; pure parser
  `parse-ripgrep-search-output.ts` attaches context events to matches
  (context between two matches serves as after+before).
- SSH: `rg -C n` / `grep -C n`; pure parser
  `parse-remote-search-output.ts`. Same guards (env/internal refused).

## Search colours + editor match highlight

- Theme vars (registry + index.css defaults, theme-editor editable):
  `--search-match-background`, `--search-match-border`,
  `--search-match-foreground`, `--search-context-foreground`,
  `--search-results-info-foreground`, `--editor-find-match-background`,
  `--editor-find-match-border`,
  `--editor-find-match-highlight-background`. Defaults chain into the
  shell palette so stock Dockflow is unchanged in spirit; VS Code
  profile ships Dark/Light Modern values as colour-layer data
  (searchEditor.findMatch*, editor.findMatch*).
- Monaco theme reads the editor find vars (palette) instead of
  deriving find colours from the accent alone.
- Opening a result parks a reveal request carrying the match
  (query + options); the editor reveals the line, selects the first
  match range and decorates every match on that line with
  `.dockflow-search-match` (theme vars), replaced on the next reveal.
