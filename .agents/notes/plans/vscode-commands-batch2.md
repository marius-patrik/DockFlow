# VS Code commands batch 2 (parity §30)

Contract for the slice stacked on `agent/vscode-next7` (colour keys,
243 checked / 408 open). Goal: every §30 command that already has a
real Dockflow handler — or one general mechanism away — becomes a
palette/keybinding command under its VS Code id. Commands with no
handler (debug, tasks, extensions, git stash/merge/checkout,
navigation history) stay out of the catalogue, never faked.

## General mechanisms (usable by every profile)

1. **Editor-action bus** (`src/lib/editor-actions.ts`): a registry
   keyed by panel id. Each mounted Monaco editor registers a
   `trigger(actionId)` runner for its panel (`editor:<path>` or the
   untitled `editor`); `runEditorAction(panelId, actionId)` runs the
   Monaco action of that id on that panel's editor and reports
   whether a runner existed. Monaco action ids are the VS Code ids
   (`editor.action.formatDocument`, `editor.action.rename`, …), so
   no translation table exists to drift.
2. **Canonical editor commands** in `App.tsx`: one `editor.*`
   command per action, handler = run the action on the active
   panel. No default bindings; keymaps are profile data.
3. **`runToolbarAction(panelId, actionId)`** in `src/lib/toolbar.ts`:
   the per-panel sibling of `runActiveToolbarAction`, so shell
   commands can run a named action on a non-active panel.
   `file.save-all` uses it over every dirty file's editor panel.
4. **Sidebar view commands** (`view.show-files`,
   `view.show-source-control`, `view.show-search`,
   `view.show-github`): set `general.sidebarSection` and expand the
   sidebar. Registered by `SidebarSection`, which owns that setting.
5. **Shell toggles**: `view.toggle-fullscreen` (document fullscreen)
   and `view.toggle-activity-bar` (pinned placement hidden ↔ the
   placement it had, defaulting to `activity-bar`).
6. **Settings deep links**: canonical commands opening Settings on
   the `json`, `keybindings` and `profiles` tabs through the
   existing `dockflow:settings-tab` channel.

## Aliases added (`src/lib/vscode-command-aliases.ts`)

Editor (19): formatDocument, rename, revealDefinition,
peekDefinition, goToReferences, quickFix, commentLine,
addSelectionToNextFindMatch, selectHighlights, insertCursorAbove,
insertCursorBelow, copyLinesDownAction, moveLinesDownAction,
deleteLines, triggerSuggest, triggerParameterHints, showHover,
marker.next, marker.prev.

Workbench (10): toggleFullScreen, view.search, files.openFile
(palette go-to-file), files.saveAll, openSettingsJson,
openKeybindingsJson, selectIconTheme, manageProfiles,
profiles.switchProfile, toggleActivityBarVisibility.

## Keymap (profile data only)

`profiles/vscode/keybindings.json` gains the VS Code bindings for
the new aliases (F11, mod+shift+f, shift+alt+f, f2, f12, alt+f12,
shift+f12, mod+., mod+/, mod+d, mod+shift+l, mod+alt+arrows,
shift+alt+arrowdown, alt+arrowdown, mod+shift+k, mod+space,
mod+shift+space, mod+k mod+i, f8 / shift+f8). Aliases themselves
carry no default binding, per the batch-1 contract.

## Verification

Unit tests: editor-action bus register/run/dispose; catalogue
contains the new ids and still excludes no-handler commands;
keymap entries all resolve to catalogue aliases. Biome + bun build
on touched files; profile-identity grep stays clean. Parity §30
boxes checked only for aliases with verified handlers
(243 → 272 checked).
