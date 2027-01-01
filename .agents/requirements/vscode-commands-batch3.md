# VS Code commands batch 3 (parity §30) <!-- req:vscode-commands-batch3-0001 -->

Preserved contract detail (former plan: vscode-commands-batch3.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-commands-batch3-0002 -->

Contract for the slice stacked on `agent/vscode-next8` (commands <!-- req:vscode-commands-batch3-0003 -->
batch 2, 272 checked / 379 open). Same rule as batches 1–2: only
commands with a real Dockflow handler — or one general mechanism
away — enter the catalogue under their VS Code id. Debug, tasks,
extensions, snippets, sync, updates, open-folder, git stash/merge
and workspace-symbol search have no handler and stay out, never
faked.

## General mechanisms (usable by every profile) <!-- req:vscode-commands-batch3-0004 -->

1. **Panel activation history** (`packages/client/src/lib/panel-history.ts`): a <!-- req:vscode-commands-batch3-0005 -->
   capped back/forward stack of activated panel ids. The shell
   records every `activePanelId` change; navigating moves the
   cursor without recording, and a fresh activation truncates the
   forward stack. Pure state machine, unit-tested; the shell
   command activates the returned panel id.
2. **Editor actions**: `editor.action.gotoLine` and <!-- req:vscode-commands-batch3-0006 -->
   `editor.action.quickOutline` join `EDITOR_ACTION_COMMANDS`
   (real Monaco actions; gotoLine already drives the status-bar
   line readout). VS Code's workbench ids alias onto them.
3. **Search replace reveal**: canonical `search.show-replace` <!-- req:vscode-commands-batch3-0007 -->
   shows the Search view (existing `view.show-search`) and fires
   `dockflow:search-replace`; `SearchView` listens, opens its
   replace row and focuses it. `search.show` is the find twin.
4. **Layout commands**: `view.focus-first-group` activates the <!-- req:vscode-commands-batch3-0008 -->
   first non-edge group's active panel;
   `view.move-panel-to-secondary-sidebar` moves the active panel
   into the secondary sidebar via the existing area machinery
   (only plain panel ids; file/browser/document tabs stay put).
5. **Window/terminal/git canonicals**: `terminal.new` opens the <!-- req:vscode-commands-batch3-0009 -->
   terminal panel in the editor area (Dockflow has one terminal
   panel; annotated in parity), `window.new` opens a new browser
   window on the app, `window.close` closes it, and
   `git.branch-command` / `git.checkout-command` delegate to the
   Source Control toolbar actions like the batch-1 git commands.
6. **Open Recent** aliases onto the palette, whose frecency <!-- req:vscode-commands-batch3-0010 -->
   ordering surfaces recent commands/files first (annotated).

## Aliases added <!-- req:vscode-commands-batch3-0011 -->

Workbench (13): gotoLine, gotoSymbol, findInFiles, <!-- req:vscode-commands-batch3-0012 -->
replaceInFiles, terminal.new, createTerminalEditor,
focusFirstEditorGroup, navigateBack, navigateForward, openRecent,
newWindow, closeWindow, movePanelToSecondarySideBar.
Git (2): git.branch, git.checkout.

## Keymap (profile data only) <!-- req:vscode-commands-batch3-0013 -->

VS Code bindings in `profiles/vscode/keybindings.json`: <!-- req:vscode-commands-batch3-0014 -->
mod+g, mod+shift+o, mod+shift+h, mod+shift+`, mod+1,
ctrl+- / ctrl+shift+- (navigate), mod+r (open recent, browser
reload is unbound in-app), mod+shift+n (new window).

## Verification <!-- req:vscode-commands-batch3-0015 -->

Unit tests: panel-history state machine; catalogue contains the <!-- req:vscode-commands-batch3-0016 -->
new ids and still excludes no-handler commands; keymap entries
resolve. Biome + bun build on touched files; profile-identity
grep clean. Parity §30 boxes checked only for verified handlers
(272 → 287 checked).
