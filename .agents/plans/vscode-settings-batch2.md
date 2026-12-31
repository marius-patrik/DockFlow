# VS Code parity — settings batch 2 (§28)

Contract for five more §28 settings keys, as general settings usable by
every profile. No new dependencies, no profile special cases: the VS
Code profile ships VS Code's own defaults as layout-layer data.

## Settings

| Key | Type | Stock default | VS Code profile |
|---|---|---|---|
| `files.associations` | text | `''` | inherited |
| `files.encoding` | select | `utf8` | `utf8` (VS Code default) |
| `window.titleBarStyle` | select `custom`/`native` | `custom` | `custom` (VS Code default) |
| `workbench.editor.showTabs` | select `multiple`/`single`/`none` | `multiple` | `multiple` (VS Code default) |
| `git.autofetch` | boolean | `false` | `true` (VS Code default) |
| `git.autofetchPeriod` | number (seconds) | `180` | `180` (VS Code default) |

All six are theme-managed workspace setting keys (schema field in
`settings.json`, default in `settings-defaults.ts`, listed in
`WORKSPACE_SETTING_KEYS` + `THEME_MANAGED_KEYS`).

## `files.associations`

VS Code's object shape (`{ "*.foo": "json" }`), flattened for the text
setting; a JSON object string is also accepted verbatim:

```
*.foo: json; **/Dockerfile.*: dockerfile; *.h: cpp
```

- Entries separated by `;`, glob left of the first `:`, Monaco language
  id right of it. Language ids must be known editor languages
  (`EDITOR_LANGUAGES`); unknown ids are dropped.
- Glob: `*` matches within a path segment, `**` across segments, `?`
  one non-separator character. A pattern without `/` matches the file
  name at any depth; a pattern with `/` matches against the full path
  (a leading `**/` is implied when the pattern does not start with
  `/` or `**/`).
- Later entries win over earlier ones (VS Code object order).
- Junk (non-string, empty segments, missing colon, empty glob or
  language) is dropped, never thrown.
- Resolution order in the editor: per-file picker override
  (`editor.languageOverrides`) > `files.associations` > server-detected
  language.

Engine: `packages/client/src/lib/workbench-options/match-file-associations.ts`
(`parseFileAssociations`, `associatedLanguage`).

## `files.encoding`

Default text encoding for opened files, one of the status-bar picker
ids (`EDITOR_ENCODINGS`). `utf8` keeps server detection (BOM sniffing,
UTF-8 fallback); any other value decodes opened files with that
encoding unless the encoding picker reopens with an explicit choice.
The save encoding follows the decoded encoding as before. Junk values
resolve to `utf8`. Engine: `resolveFilesEncoding` in the same module
family (`packages/client/src/lib/workbench-options/resolve-files-encoding.ts`).

## `window.titleBarStyle`

`custom` shows Dockflow's titlebar chrome; `native` hides it (the OS /
browser chrome is the title bar), composing with
`window.customTitleBarVisibility` (either one hiding wins). Edit mode
always shows the bar so it stays configurable. Junk resolves to
`custom`.

## `workbench.editor.showTabs`

Applied as `data-show-tabs` on the document element from the settings
apply path; CSS in `index.css`:
- `multiple`: stock tab bars.
- `single`: only the active tab of each group is shown.
- `none`: tab bars hidden entirely (groups keep their content; the
  tab bar's actions row collapses with it).

Junk resolves to `multiple`.

## `git.autofetch` / `git.autofetchPeriod`

While the Source Control panel is mounted, a silent `git.fetch` runs
every `git.autofetchPeriod` seconds (clamped 30–3600, junk → 180) when
`git.autofetch` is on; results invalidate git queries without toasts,
errors stay silent (offline remotes must not spam). Manual fetch keeps
its toast. Engine: `resolveAutofetchPeriodMs` in
`packages/client/src/lib/workbench-options/resolve-git-autofetch.ts`.

## Verification

Unit tests `.dev/tests/unit/vscode-settings-batch2.test.ts`: associations
parse/match/order/junk, encoding resolver, title-bar style resolver,
show-tabs resolver, autofetch period clamp, schema/defaults/theme-managed
contract for all six keys. Biome error-level clean on touched files,
bun-build syntax on touched components.
