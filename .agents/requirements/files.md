# Explorer requirements (`files`) <!-- req:files-0001 -->

Status: done (PRD §5.1). Panel id `files` in the `PANEL_IDS` registry <!-- req:files-0002 -->
(`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope <!-- req:files-0003 -->

Explorer is the workspace file surface: one shared file-tree component <!-- req:files-0004 -->
serves the full tab and the compact sidebar tree, driven by the active
repo/workspace selection. It covers browsing, search, and real file
CRUD; editing belongs to the per-file editor and Document tabs it opens.

## User-visible behaviour <!-- req:files-0005 -->

- Tree with file-type icons, live filesystem updates, and a sidebar <!-- req:files-0006 -->
  highlight derived from the active panel that clears on close.
  Clicking a folder row expands/collapses it in both the sidebar
  tree and the Explorer panel (single-click by default,
  `workbench.treeExpandMode`), including with the hover preview on.
- Ripgrep-backed search; file routing derives from the canonical <!-- req:files-0007 -->
  file-type registry (`packages/client/src/lib/file-types.ts`, #1818):
  advertised readable document formats open in a Document tab,
  `.ai`/`.ait`/`.svg`/`.svgz`/`.eps`/`.dxf`/`.dwg` open in the
  Illustrator panel by workspace path, other files in editor tabs.
  Advertised equals openable: a format that cannot open says so in
  its catalogue instead of being listed readable. The advertised
  sets are enumerated row by row in the generated
  [file types inventory](file-types-inventory.md), derived from the
  registry and never hand-maintained.
- Tools live in the chrome: global toolbar, omnibar (files), context <!-- req:files-0008 -->
  menu, and keybindings, per the contribution systems.
- The active repo from the repo selector drives the tree root. <!-- req:files-0009 -->
- Trash (toolbar/View menu) opens the shared node trash bin: every <!-- req:files-0010 -->
  file-like kind registered in `nodes`, with restore (a reused live
  name surfaces a readable conflict), delete-forever and empty-trash
  behind confirmation, and the server retention period shown.

## API, data, and persistence <!-- req:files-0011 -->

- Server procedures: the `files` tRPC router (inspection, mutation, <!-- req:files-0012 -->
  search) plus `repos` for the active-repo selection; every procedure
  projects as an MCP tool with the same permissions.
- The filesystem on the serving host is the source of truth for file <!-- req:files-0013 -->
  content. Panel/layout/settings state persists per account in
  localStorage and Postgres, newer copy winning on sign-in.

## Configuration <!-- req:files-0014 -->

Preferences → Workspace: `explorer.*` (sort order, hidden files, <!-- req:files-0015 -->
compact folders, auto-reveal, decorations, favourites/tags, hover
preview, inline editing, delete/drag confirmation, file nesting) and
`files.*` (associations, exclude/watcher-exclude, encoding, EOL,
auto-save). Every value applies through the one settings system.

## Invariants and security <!-- req:files-0016 -->

- All file access passes the shared path-traversal and symlink guards; <!-- req:files-0017 -->
  client-supplied roots resolve through validated repo ids.
- `.env` files are refused except `.env.example`; app-internal <!-- req:files-0018 -->
  directories (`data/`, `.git/`, `.postgres-data/`) stay unreachable
  through this surface.
- Sessions gate every procedure; destructive MCP tools stay two-step <!-- req:files-0019 -->
  confirmation-gated.

## Verification <!-- req:files-0020 -->

`.dev/scripts/client-smoke.ts`, `.dev/scripts/security-smoke.ts`, <!-- req:files-0021 -->
`.dev/scripts/repo-selector-smoke.ts`, and `bun run verify`; UI changes
carry PR screenshots of the live client.

## Links <!-- req:files-0022 -->

- [PRD §5.1](../PRD.md) · [VS Code requirements](vscode.md) <!-- req:files-0023 -->
- Contracts: [repo selector](../requirements/repo-selector.md), <!-- req:files-0024 -->
  [global toolbar](../requirements/global-toolbar.md)
- Decisions: [0007 hook/contribution systems](../decisions/0007-hook-contribution-systems.md), <!-- req:files-0025 -->
  [0008 omnibar contributions](../decisions/0008-omnibar-contributions.md),
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [0026 global toolbar](../decisions/0026-global-toolbar-focused-target.md)
