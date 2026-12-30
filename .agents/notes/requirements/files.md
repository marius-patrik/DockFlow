# Explorer requirements (`files`)

Status: done (PRD §5.1). Panel id `files` in the `PANEL_IDS` registry
(`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope

Explorer is the workspace file surface: one shared file-tree component
serves the full tab and the compact sidebar tree, driven by the active
repo/workspace selection. It covers browsing, search, and real file
CRUD; editing belongs to the per-file editor and Document tabs it opens.

## User-visible behaviour

- Tree with file-type icons, live filesystem updates, and a sidebar
  highlight derived from the active panel that clears on close.
- Ripgrep-backed search; document-type files open in a Document tab,
  other files in editor tabs.
- Tools live in the chrome: global toolbar, omnibar (files), context
  menu, and keybindings, per the contribution systems.
- The active repo from the repo selector drives the tree root.
- Trash (toolbar/View menu) opens the shared node trash bin: every
  file-like kind registered in `nodes`, with restore (a reused live
  name surfaces a readable conflict), delete-forever and empty-trash
  behind confirmation, and the server retention period shown.

## API, data, and persistence

- Server procedures: the `files` tRPC router (inspection, mutation,
  search) plus `repos` for the active-repo selection; every procedure
  projects as an MCP tool with the same permissions.
- The filesystem on the serving host is the source of truth for file
  content. Panel/layout/settings state persists per account in
  localStorage and Postgres, newer copy winning on sign-in.

## Configuration

Preferences → Workspace: `explorer.*` (sort order, hidden files,
compact folders, auto-reveal, decorations, favourites/tags, hover
preview, inline editing, delete/drag confirmation, file nesting) and
`files.*` (associations, exclude/watcher-exclude, encoding, EOL,
auto-save). Every value applies through the one settings system.

## Invariants and security

- All file access passes the shared path-traversal and symlink guards;
  client-supplied roots resolve through validated repo ids.
- `.env` files are refused except `.env.example`; app-internal
  directories (`data/`, `.git/`, `.postgres-data/`) stay unreachable
  through this surface.
- Sessions gate every procedure; destructive MCP tools stay two-step
  confirmation-gated.

## Verification

`.dev/scripts/client-smoke.ts`, `.dev/scripts/security-smoke.ts`,
`.dev/scripts/repo-selector-smoke.ts`, and `bun run verify`; UI changes
carry PR screenshots of the live client.

## Links

- [PRD §5.1](../../PRD.md) · [VS Code requirements](vscode.md)
- Plans: [repo selector](../plans/repo-selector.md),
  [file nesting](../plans/vscode-file-nesting.md),
  [global toolbar](../plans/global-toolbar.md)
- Decisions: [0007 hook/contribution systems](../decisions/0007-hook-contribution-systems.md),
  [0008 omnibar contributions](../decisions/0008-omnibar-contributions.md),
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [0026 global toolbar](../decisions/0026-global-toolbar-focused-target.md)
