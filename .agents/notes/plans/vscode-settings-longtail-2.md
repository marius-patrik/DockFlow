# VS Code settings long tail 2 (slice 9 remainder)

Contract for the next batch of §28 settings keys. Every key is a general
Dockflow customisation: schema field in `settings.json` (stock default =
current behaviour), theme-managed so any profile ships its value as
layout-layer data, a real consumer, and a unit-tested pure engine where
the mapping is non-trivial. No profile branches, no new dependencies.

## Keys in this batch

| VS Code key | Dockflow key | Default (stock) | VS Code profile | Consumer |
| --- | --- | --- | --- | --- |
| `files.associations` | `files.associations` | `""` | `""` | Code panel language resolution: comma-separated `pattern=language` pairs (e.g. `*.tpl=html,Dockerfile*=dockerfile`); a per-file language-mode override from the status bar still wins |
| `explorer.fileNesting.enabled` | `explorer.fileNesting.enabled` | `false` | `true` | Explorer: matching sibling files nest under their parent file row |
| `explorer.fileNesting.patterns` | `explorer.fileNesting.patterns` | VS Code default patterns | same, explicit | Nesting pattern table (below) |
| `git.autofetch` | `git.autofetch` | `false` | `true` | Source Control silently fetches on mount and on the period while mounted; failures are silent, no toast |
| `git.autofetchPeriod` | `git.autofetchPeriod` | `180` (minutes) | `180` | Autofetch interval, clamped 1–1440 |

## Pure engines

- `packages/client/src/lib/workbench-options/file-associations.ts`:
  `parseFileAssociations(value): {pattern, language}[]` (comma list of
  `pattern=language`, trimmed, junk entries dropped, language ids
  lower-cased) and `associatedLanguage(path, associations): string | null`.
  Glob semantics match `files.exclude`: `**/` any depth, `*` within one
  segment, `?` one non-separator character; a pattern with no slash
  matches the basename. Later entries win over earlier ones.
- `packages/client/src/lib/workbench-options/file-nesting.ts`:
  `parseFileNestingPatterns(value): {parent, children[]}[]` — entries are
  `;`-separated `parentGlob = childGlob, childGlob…`; child globs may
  contain `${capture}` (the text the parent's single `*` matched).
  `nestFileEntries(entries, patterns)` groups sibling **files**: a file
  matching a parent glob adopts sibling files matching its expanded
  child globs; nesting chains (a.ts > a.js > a.js.map), and a parent
  never adopts itself. Directories pass through untouched.
  Order is preserved; nested children keep their sorted order.

Default nesting patterns (VS Code's defaults, in Dockflow's text form):
`*.ts = ${capture}.js, ${capture}.d.ts, ${capture}.js.map; *.js = ${capture}.js.map, ${capture}.min.js, ${capture}.d.ts; *.jsx = ${capture}.js; *.tsx = ${capture}.ts; tsconfig.json = tsconfig.*.json; package.json = package-lock.json, yarn.lock, pnpm-lock.yaml, bun.lockb; *.css = ${capture}.css.map; *.scss = ${capture}.css; *.sass = ${capture}.css; *.less = ${capture}.css`

## Explorer nesting UI

When enabled, each directory level (root included) groups its sorted
entries through `nestFileEntries`. A parent file row gains a chevron;
clicking the row opens the file and toggles the nested children
(indented one level, rendered as ordinary file rows with the same
context actions, drag and decorations). Nested state is per row and
starts collapsed, except auto-reveal expands a parent whose nested
child is the active file.

## Autofetch

`GitPanel` runs a silent `git.fetch` mutation (invalidate on success,
no toast either way) once when the panel mounts with autofetch on and
then every `git.autofetchPeriod` minutes while mounted. Manual fetch
keeps its toast. The fetch itself is the existing server procedure with
its existing guards; nothing new crosses the wire.

## Persistence / migration

Settings persist localStorage + Postgres per account and per profile like
every theme-managed key; defaults reproduce stock behaviour, so existing
accounts see no change until they switch profile or edit the setting.
`settings-defaults.ts` is regenerated from `settings.json`.
