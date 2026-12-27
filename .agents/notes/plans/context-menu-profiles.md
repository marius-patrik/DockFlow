# Context menu: clipboard at root + native profile menus

Patrik 2026-12-28: clipboard is never a submenu — all its options sit at
the root of the right-click menu, in every profile. The Windows, macOS
and VS Code profiles replicate their native context menus as closely as
the existing action catalogue allows.

## Mechanism (general, no profile branches)

- `GlobalContextMenu` builds named **sections** (`target`, `send-to`,
  `provider-extras`, `primary`, `clipboard`, `shell-element`,
  `find-in-files`, `target-groups`, `contributions`, `panel`, `window`,
  `layout`, `view`, `app`, `edit-layout`) and renders them in a canonical
  order per menu context (input / editor / tab / generic / chrome).
- The context-menu config layer (`general.contextMenu`, profile
  `context-menu.json`) gains per-scope section controls:
  - `sections`: ordered section ids; unlisted sections keep canonical
    order after the listed ones.
  - `hiddenSections`: sections omitted for that scope.
  - `rootSections`: sections rendered flat at root instead of as a
    submenu (window / layout / view / app / panel / contribution groups).
  `*` applies everywhere; a scope's own `sections` beats `*`,
  `hiddenSections`/`rootSections` union with `*`. Layer merging follows
  the existing rules (top wins per field; section lists union where the
  semantics are additive).
- **Clipboard invariant (code, not config):** the clipboard section
  always renders at root and cannot be hidden or demoted to a submenu by
  any layer. When the clicked target supplies its own cut/copy/paste
  actions (e.g. `file.cut`), those replace the generic duplicates at
  root; select-all and clipboard history remain.
- Native replication is profile **data**: order, labels, groups, hidden
  ids and section layout in `profiles/{windows,macos,vscode}/context-menu.json`.
  Actions with no Dockflow equivalent are omitted, never faked; Dockflow
  shell sections (window/layout/view/app) move behind the native-shaped
  root items or hide per profile, reachable again by user config on top.

## Native shapes replicated

- **Windows 11** (Explorer / text): Open first, then the clipboard row
  (Cut/Copy/Paste at root), Rename, Delete; text fields get
  Cut/Copy/Paste/Select all at root; shell sections hidden so the menu
  reads like Explorer's, not Dockflow's.
- **macOS** (Finder / text): Open, clipboard at root, Rename…,
  Move to Trash wording for delete, Copy Path as "Copy … as Pathname"
  style label; shell sections hidden.
- **VS Code** (Explorer / editor / tab): file menu order Open,
  New File/New Folder, Cut/Copy/Paste, Copy Path, Rename, Delete;
  editor clipboard at root with Find in Files; tab menu Close family at
  root in VS Code order (Close, Close Others, Close to the Right, Keep
  Open, Pin, Split); shell sections hidden.

## Verification

Unit tests for section resolution (order/hidden/root, clipboard
invariant, layer merge), profile JSON parse + invariant test (clipboard
never hidden/submenu in any shipped profile), context-menu smoke,
Biome + scoped build. Headless screenshot after merge + hard-reload.
