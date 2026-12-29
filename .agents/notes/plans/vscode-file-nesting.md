# VS Code parity — Explorer file nesting

Contract for `explorer.fileNesting.enabled` / `.patterns` / `.expand`
(parity §4 + §28), as general Explorer settings usable by every profile.
No new dependencies, no profile special cases: the VS Code profile ships
VS Code's own defaults as layout-layer data.

## Settings

| Key | Type | Stock default | VS Code profile |
|---|---|---|---|
| `explorer.fileNesting.enabled` | boolean | `false` | `false` (VS Code default) |
| `explorer.fileNesting.patterns` | text | VS Code default pattern set | same (inherited) |
| `explorer.fileNesting.expand` | boolean | `true` | `true` (VS Code default) |

All three are theme-managed workspace setting keys (schema field in
`settings.json`, default in `settings-defaults.ts`, listed in
`WORKSPACE_SETTING_KEYS` + `THEME_MANAGED_KEYS`).

## Pattern format

VS Code's object shape, flattened for the text setting (a JSON object
string is also accepted verbatim):

```
*.ts: ${capture}.js, ${capture}.d.ts; package.json: package-lock.json, yarn.lock
```

- Entries separated by `;`, parent pattern left of the first `:`.
- Child patterns comma-separated; `${capture}` expands to whatever the
  parent pattern's `*` matched (`app.ts` → capture `app`).
- A parent pattern without `*` matches that exact file name; its child
  patterns are literal names (any `${capture}` expands to empty).
- Junk (non-string, empty segments, missing colon, empty child list) is
  dropped, never thrown.

Default pattern set mirrors VS Code's shipped
`explorer.fileNesting.patterns` (ts/js, package.json, .env, etc.).

## Engine (`packages/client/src/lib/workbench-options/nest-explorer-entries.ts`)

Pure, one function per file convention:

- `parseFileNestingPatterns(value: unknown): FileNestingPattern[]`
- `nestExplorerEntries(entries, patterns): NestedExplorerEntry<T>[]`
  where each row is `{ entry, children: T[] }`.

Rules: only files nest and only files are parents; a child is claimed by
the first parent (in list order) whose expanded child pattern matches its
name exactly; a file that is itself a parent with children is never
claimed as a child; unclaimed entries keep their relative order, children
keep theirs. Directories pass through untouched.

## Explorer wiring

`FileTree` resolves the three settings, groups each directory listing
(root + every `DirectoryNode`) through the engine after exclude-filtering
and sorting, and renders a parent file with a twistie: click twistie
toggles, click name opens. Initial expansion follows
`explorer.fileNesting.expand`; per-path toggles are session state.
Nested children render one indent deeper through the same row renderer,
so decorations, context menus, drag and auto-reveal keep working.
