# VS Code parity — settings batch 2 (§28) <!-- req:vscode-settings-batch2-0001 -->

Preserved contract detail (former plan: vscode-settings-batch2.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-settings-batch2-0002 -->

Contract for five more §28 settings keys, as general settings usable by <!-- req:vscode-settings-batch2-0003 -->
every profile. No new dependencies, no profile special cases: the VS
Code profile ships VS Code's own defaults as layout-layer data.

## Settings <!-- req:vscode-settings-batch2-0004 -->

<!-- req:vscode-settings-batch2-0005 -->

| Key | Type | Stock default | VS Code profile |
|---|---|---|---|
| `files.associations` | text | `''` | inherited | <!-- req:vscode-settings-batch2-0030 -->
| `files.encoding` | select | `utf8` | `utf8` (VS Code default) | <!-- req:vscode-settings-batch2-0031 -->
| `window.titleBarStyle` | select `custom`/`native` | `custom` | `custom` (VS Code default) | <!-- req:vscode-settings-batch2-0032 -->
| `workbench.editor.showTabs` | select `multiple`/`single`/`none` | `multiple` | `multiple` (VS Code default) | <!-- req:vscode-settings-batch2-0033 -->
| `git.autofetch` | boolean | `false` | `true` (VS Code default) | <!-- req:vscode-settings-batch2-0034 -->
| `git.autofetchPeriod` | number (seconds) | `180` | `180` (VS Code default) | <!-- req:vscode-settings-batch2-0035 -->

All six are theme-managed workspace setting keys (schema field in <!-- req:vscode-settings-batch2-0006 -->
`settings.json`, default in `settings-defaults.ts`, listed in
`WORKSPACE_SETTING_KEYS` + `THEME_MANAGED_KEYS`).

## `files.associations` <!-- req:vscode-settings-batch2-0007 -->

VS Code's object shape (`{ "*.foo": "json" }`), flattened for the text <!-- req:vscode-settings-batch2-0008 -->
setting; a JSON object string is also accepted verbatim:

<!-- req:vscode-settings-batch2-0009 -->

```
*.foo: json; **/Dockerfile.*: dockerfile; *.h: cpp
```

- Entries separated by `;`, glob left of the first `:`, Monaco language <!-- req:vscode-settings-batch2-0010 -->
  id right of it. Language ids must be known editor languages
  (`EDITOR_LANGUAGES`); unknown ids are dropped.
- Glob: `*` matches within a path segment, `**` across segments, `?` <!-- req:vscode-settings-batch2-0011 -->
  one non-separator character. A pattern without `/` matches the file
  name at any depth; a pattern with `/` matches against the full path
  (a leading `**/` is implied when the pattern does not start with
  `/` or `**/`).
- Later entries win over earlier ones (VS Code object order). <!-- req:vscode-settings-batch2-0012 -->
- Junk (non-string, empty segments, missing colon, empty glob or <!-- req:vscode-settings-batch2-0013 -->
  language) is dropped, never thrown.
- Resolution order in the editor: per-file picker override <!-- req:vscode-settings-batch2-0014 -->
  (`editor.languageOverrides`) > `files.associations` > server-detected
  language.

Engine: `packages/client/src/lib/workbench-options/match-file-associations.ts` <!-- req:vscode-settings-batch2-0015 -->
(`parseFileAssociations`, `associatedLanguage`).

## `files.encoding` <!-- req:vscode-settings-batch2-0016 -->

Default text encoding for opened files, one of the status-bar picker <!-- req:vscode-settings-batch2-0017 -->
ids (`EDITOR_ENCODINGS`). `utf8` keeps server detection (BOM sniffing,
UTF-8 fallback); any other value decodes opened files with that
encoding unless the encoding picker reopens with an explicit choice.
The save encoding follows the decoded encoding as before. Junk values
resolve to `utf8`. Engine: `resolveFilesEncoding` in the same module
family (`packages/client/src/lib/workbench-options/resolve-files-encoding.ts`).

## `window.titleBarStyle` <!-- req:vscode-settings-batch2-0018 -->

`custom` shows Dockflow's titlebar chrome; `native` hides it (the OS / <!-- req:vscode-settings-batch2-0019 -->
browser chrome is the title bar), composing with
`window.customTitleBarVisibility` (either one hiding wins). Edit mode
always shows the bar so it stays configurable. Junk resolves to
`custom`.

## `workbench.editor.showTabs` <!-- req:vscode-settings-batch2-0020 -->

Applied as `data-show-tabs` on the document element from the settings <!-- req:vscode-settings-batch2-0021 -->
apply path; CSS in `index.css`:
- `multiple`: stock tab bars. <!-- req:vscode-settings-batch2-0022 -->
- `single`: only the active tab of each group is shown. <!-- req:vscode-settings-batch2-0023 -->
- `none`: tab bars hidden entirely (groups keep their content; the <!-- req:vscode-settings-batch2-0024 -->
  tab bar's actions row collapses with it).

Junk resolves to `multiple`. <!-- req:vscode-settings-batch2-0025 -->

## `git.autofetch` / `git.autofetchPeriod` <!-- req:vscode-settings-batch2-0026 -->

While the Source Control panel is mounted, a silent `git.fetch` runs <!-- req:vscode-settings-batch2-0027 -->
every `git.autofetchPeriod` seconds (clamped 30–3600, junk → 180) when
`git.autofetch` is on; results invalidate git queries without toasts,
errors stay silent (offline remotes must not spam). Manual fetch keeps
its toast. Engine: `resolveAutofetchPeriodMs` in
`packages/client/src/lib/workbench-options/resolve-git-autofetch.ts`.

## Verification <!-- req:vscode-settings-batch2-0028 -->

Unit tests `.dev/tests/unit/vscode-settings-batch2.test.ts`: associations <!-- req:vscode-settings-batch2-0029 -->
parse/match/order/junk, encoding resolver, title-bar style resolver,
show-tabs resolver, autofetch period clamp, schema/defaults/theme-managed
contract for all six keys. Biome error-level clean on touched files,
bun-build syntax on touched components.
