# VS Code commands batch 4 (parity §30)

Contract for the slice stacked on `agent/vscode-next19` (settings
batch 4, 376 checked / 275 open). Same rule as batches 1–3: only
commands with a real Dockflow handler — or one general mechanism
away — enter the catalogue under their VS Code id. The seven debug
commands (`workbench.view.debug`, `workbench.action.debug.*`) have
no debug-adapter surface and stay out, never faked; they are the
whole remaining §30 tail after this batch.

## General mechanisms (usable by every profile)

1. **Palette open-with-query** (`packages/client/src/lib/palette/palette-open-request.ts`):
   any command can open the command palette prefilled with a query
   (sessionStorage park + window event, same shape as the settings
   field deep-link). The palette consumes the query on open instead
   of clearing its input.
2. **Dynamic palette commands** (`packages/client/src/lib/palette/replace-dynamic-commands.ts`):
   a named group of commands registered at runtime (tasks, workspace
   symbols) replaces its previous registration wholesale, so stale
   entries never accumulate. Entries are ordinary keybinding-registry
   commands: palette-visible, rebindable, aliasable.
3. **Workspace tasks** (`packages/client/src/lib/tasks/parse-workspace-tasks.ts`):
   pure parser over `package.json` scripts (`bun run <script>`) and
   `.vscode/tasks.json` (`label` + `command` + `args`, shell-quoted).
   Junk/missing files yield no tasks, never throw.
4. **User snippets** (`packages/client/src/lib/snippets/parse-code-snippets.ts` +
   `register-snippet-completions.ts`): VS Code-format
   `.vscode/dockflow.code-snippets` in the active workspace, parsed
   purely (name/prefix/body/description/scope) and offered as Monaco
   snippet completions in every editor, scope-filtered by language.
5. **Workspace symbols** (`packages/client/src/lib/symbols/parse-workspace-symbol-results.ts`):
   definition lines from the existing server ripgrep search
   (`files.search`, regex mode) parsed with the shared outline
   scanner into name/kind/path/line entries.

## Canonical commands (App shell)

- `file.open-folder` — opens Explorer and fires
  `dockflow:open-folder`; the repo selector (workspace folders,
  clones, GitHub repos) listens and opens its picker. Switching
  sets the active workspace context Files/Git/terminals follow.
- `general.extensions` — Settings → Language servers tab (install /
  manage language tooling, Dockflow's extension surface), via the
  existing settings-tab deep-link.
- `general.sync-configure` — Settings form, where account sync
  state is shown (signed-in settings sync per account/profile;
  signed-out stays in the browser).
- `general.check-for-updates` — honours `update.channel`: `none`
  reports updates off; otherwise checks the server health endpoint
  and reports the running version/channel (self-hosted: the server
  is the update source; no self-updater is faked).
- `editor.configure-snippets` — opens
  `.vscode/dockflow.code-snippets`, creating it with a template
  first when absent (files API, active workspace).
- `tasks.run` — reads `package.json` + `.vscode/tasks.json`,
  registers one `Run Task: <label>` dynamic command per task
  (handler opens the terminal and runs the command there via the
  existing `dockflow:terminal-run` event), then opens the palette
  prefilled `Run Task`. No tasks → toast, palette stays closed.
- `editor.show-all-symbols` — server definition search, registers
  one `Symbol: <name>` dynamic command per hit (handler opens the
  file and reveals the line via the existing reveal-line request),
  then opens the palette prefilled `Symbol:`. No hits → toast.

## Aliases added (7)

`workbench.view.extensions`, `workbench.action.files.openFolder`,
`workbench.action.tasks.runTask`, `workbench.action.configureSnippets`,
`workbench.action.sync.configure`, `workbench.action.checkForUpdates`,
`workbench.action.showAllSymbols`.

## Keymap (profile data only)

VS Code bindings in `profiles/vscode/keybindings.json`:
mod+shift+x (extensions), mod+k mod+o (open folder),
mod+shift+b (run task — VS Code's build-task binding; runTask itself
is unbound in VS Code, annotated), mod+t (workspace symbols).
Snippets/sync/updates are unbound in VS Code and stay unbound.

## Verification

Unit tests `.dev/tests/unit/vscode-commands-batch4.test.ts`: task/snippet/
symbol parsers (incl. junk), dynamic-command replacement, catalogue
contains the seven ids and still excludes the debug seven, keymap
entries resolve. i18n parity, Biome on touched files, bun-build
syntax on touched modules. Parity §30 boxes checked only for the
verified handlers above (376 → 383 checked / 268 open).
