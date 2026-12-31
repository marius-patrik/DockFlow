# Layout editor — panel requirements <!-- req:layout-0001 -->

Status: done (PRD §5.23, §4). Panel id `layout`, component <!-- req:layout-0002 -->
`packages/client/src/panels/LayoutEditorPanel.tsx` rendering `ShellEditPanel` inside
the shell-layout provider. The declarative whole-shell tree
(`packages/client/src/lib/declarative-layout/whole-shell-layout-document.ts`)
expresses the full composition as data; renderer/profiles/
edit-mode-on-tree are PLAN TODO plan work.

## Purpose <!-- req:layout-0003 -->

The shell itself is editable: every chrome element movable, <!-- req:layout-0004 -->
removable and inspectable, and every window tiled or floating as
peers — one general layout system for every profile and user.

## Behaviour <!-- req:layout-0005 -->

- Shell layout edit mode: every element type movable between <!-- req:layout-0006 -->
  titlebar, statusbar and sidebar (drag everything, tab bar included;
  chevrons placeable), an inspector (flex/align/style plus generated
  settings forms for every schema field and theme variable), an
  add-element palette and reset. Edit mode renders every region
  expanded and selectable regardless of zen/hidden/collapsed state,
  which shows as a badge; exiting restores persisted visibility. Reachable from the View menu,
  `Cmd+Shift+L`, Appearance, the account menu, right-click on
  chrome, and the command palette. Entering edit mode opens the
  Layout editor as a floating window by default; it docks, splits
  and pins like any tab.
- Default Dockflow layout: titlebar menubar, repo selector, <!-- req:layout-0007 -->
  separator, omnibar (location selector and chevron inside it), then
  the global toolbar, version and layout controls; pinned apps and
  file tree in the sidebar with the account menu at its bottom;
  git/setup/sync status and sidebar toggle in the statusbar. Every
  element stays movable and removable.
- Dockview workspace: split, float, maximise, drag tabs between the <!-- req:layout-0008 -->
  main area and a secondary panel area and a secondary sidebar edge
  area; `+` button and layout controls in every tab bar.
- Desktop window manager: first-class tiling (columns/rows/grid/ <!-- req:layout-0009 -->
  main+stack/spiral/monocle, directional focus/swap/resize,
  equalize) and first-class floating (drag/resize, z-order,
  always-on-top, snap with preview, picture-in-picture,
  minimize/restore) as peers; tile⇄float preserves geometry;
  workspaces with per-workspace layout and tiling memory, overview,
  window rules, scratchpad; commands, keybindings and context menu
  for all of it.
- Pinned apps placement: sidebar, activity bar (any side), macOS <!-- req:layout-0010 -->
  floating dock, or Windows bottom activity bar as taskbar,
  drag-reorder, live switch, profile defaults as data.

## API / data <!-- req:layout-0011 -->

- Dockview layout blob: tRPC `layouts.get`/`layouts.save` <!-- req:layout-0012 -->
  (`packages/server/src/trpc.ts`) over the per-account `layouts` table,
  session-gated, optimistic concurrency via `baseUpdatedAt`,
  idempotent re-save; localStorage mirror, newer copy wins.
- Shell layout elements persist in the settings record <!-- req:layout-0013 -->
  (`general.shellLayout`) through the revisioned save queue;
  deterministic shell-layout ids keep saves stable.
- Profile layout layers are YAML in resource packs <!-- req:layout-0014 -->
  (`.data/resourcepacks/<pack>/`) mirrored per user by the
  `profiles` router (`packages/server/src/profiles.ts`); the settings record
  is the sync source of truth.
- Corrupt layout blobs are pruned, unknown panels skipped, reset <!-- req:layout-0015 -->
  closes all; saved pop-out layouts restore as floating windows.

## Configuration <!-- req:layout-0016 -->

- `settings.yaml` Layout section (sidebar, secondary areas, pinned <!-- req:layout-0017 -->
  apps, omnibar and button placement): profiles set these, user
  choices override, and an edited shell layout wins over the seed
  settings it replaces.
- Window rules (panel glob → floating/tiled/snap/always-on-top/ <!-- req:layout-0018 -->
  workspace) edit in Appearance with a match tester.

## Invariants <!-- req:layout-0019 -->

- Tiling and floating are peers: switching modes preserves window <!-- req:layout-0020 -->
  identity, tabs and geometry memory.
- Placement settings seed the shell layout; once the user edits the <!-- req:layout-0021 -->
  layout, the layout wins — one source of truth at a time.
- Layout restore is fail-soft per panel and fail-honest overall: <!-- req:layout-0022 -->
  corrupt data prunes, it never blanks the shell.
- No profile special cases: VS Code/macOS/Windows/Dockflow looks are <!-- req:layout-0023 -->
  layer data over the same elements.

## Verification <!-- req:layout-0024 -->

- `.dev/scripts/e2e-default-layout.ts` checks the default layout; <!-- req:layout-0025 -->
  `.dev/scripts/client-smoke.ts` renders the signed-in shell with a clean
  console; unit tests run under `bun test ./.dev/tests/unit`.
- UI changes carry screenshots; drag interactions verify zero <!-- req:layout-0026 -->
  settings writes during drag, commit on release.

## Links <!-- req:layout-0027 -->

- PRD §4, §5.23: [`../../PRD.md`](../PRD.md) <!-- req:layout-0028 -->
- Plans: [`../plans/desktop-tiling.md`](../plans/desktop-tiling.md), <!-- req:layout-0029 -->
  [`layout-edit-everything.md`](layout-edit-everything.md),
  [`../plans/declarative-layout.md`](../plans/declarative-layout.md),
  [`../plans/one-shell-sidebar.md`](../plans/one-shell-sidebar.md),
  [`../requirements/global-toolbar.md`](../requirements/global-toolbar.md)
- Decisions: [`../decisions/0003-dockview-layout.md`](../decisions/0003-dockview-layout.md), <!-- req:layout-0030 -->
  [`../decisions/0023-secondary-sidebar-edge-area.md`](../decisions/0023-secondary-sidebar-edge-area.md),
  [`../decisions/0025-pinned-apps-placement.md`](../decisions/0025-pinned-apps-placement.md),
  [`../decisions/0026-global-toolbar-focused-target.md`](../decisions/0026-global-toolbar-focused-target.md),
  [`../decisions/0027-async-ownership-save-queue-account-epoch.md`](../decisions/0027-async-ownership-save-queue-account-epoch.md)
- Sibling contracts: [`appearance.md`](appearance.md), <!-- req:layout-0031 -->
  [`settings.md`](settings.md)
