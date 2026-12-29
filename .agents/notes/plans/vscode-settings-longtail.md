# VS Code settings long tail (slice 9 remainder)

Contract for the next batch of §28 settings keys. Every key is a general
Dockflow customisation: schema field in `settings.json` (stock default =
current behaviour), theme-managed so any profile ships its value as
layout-layer data, a real consumer, and a unit-tested pure resolver where
the mapping is non-trivial. No profile branches, no new dependencies.

## Keys in this batch

| VS Code key | Dockflow key | Default (stock) | VS Code profile | Consumer |
| --- | --- | --- | --- | --- |
| `editor.cursorStyle` | `editor.cursorStyle` | `line` | `line` | `useMonacoOptions` via editor-options resolver; all Monaco surfaces |
| `editor.cursorBlinking` | `editor.cursorBlinking` | `smooth` | `blink` | same; reduced motion forces `solid` |
| `breadcrumbs.enabled` | `breadcrumbs.enabled` | `false` | `true` | Code panel breadcrumb bar (path segments; folder click opens Explorer, file segment is current) |
| `files.exclude` | `files.exclude` | `""` | `**/.git,**/.DS_Store,**/node_modules` | Explorer tree filter (comma-separated globs) |
| `explorer.compactFolders` | `explorer.compactFolders` | `false` | `true` | Explorer: single-child folder chains render as one `a/b/c` row |
| `explorer.confirmDragAndDrop` | `explorer.confirmDragAndDrop` | `true` | `true` | Explorer drag-and-drop move (new) asks before moving when on |
| `git.decorations.enabled` | `git.decorationsEnabled` | `true` | `true` | Explorer git badges/colours master toggle (ANDed with the two explorer decoration keys) |

## Pure engines

- `resolveEditorSettingsOptions` gains `cursorStyle` / `cursorBlinking`
  (junk → stock).
- `packages/client/src/lib/workbench-options/match-files-exclude.ts`:
  `parseFilesExclude(value): string[]` (comma list, trimmed, junk-tolerant)
  and `isExcludedPath(path, patterns): boolean`. Glob semantics:
  `**/` prefix matches at any depth, `/**` suffix matches everything under,
  `*` matches within one segment, `?` one non-separator character; a
  pattern with no slash matches the basename at any depth. Matching is
  against the workspace-relative POSIX path; a directory match hides the
  whole subtree because children are only listed through it.
- `packages/client/src/lib/workbench-options/compact-folder-chain.ts`:
  `compactFolderChain(entries)` returns the single directory entry when a
  folder contains exactly one entry and it is a directory, else null —
  the tree walks the chain and labels the row with the joined names.

## Explorer drag and drop

Entries are draggable (HTML5 DnD, `application/x-dockflow-file` payload =
workspace-relative path); directory rows and the tree background are drop
targets. Dropping moves via the existing `files.rename` mutation (same
server guards). Refused client-side with a toast: dropping onto itself,
into its own subtree, or into its current parent. When
`explorer.confirmDragAndDrop` is on, a confirm dialog names source and
destination first. Drop target highlights with the accent background.

## Breadcrumbs

When `breadcrumbs.enabled`, the Code panel shows a slim bar above Monaco:
folder segments (click → open Explorer panel) separated by chevrons, then
the file name with its file icon. It is content, not a toolbar: no actions
beyond navigation, height from density text size, theme tokens only.

## Persistence / migration

Settings persist localStorage + Postgres per account and per profile like
every theme-managed key; defaults reproduce stock behaviour, so existing
accounts see no change until they switch profile or edit the setting.
`settings-defaults.ts` is regenerated from `settings.json`.
