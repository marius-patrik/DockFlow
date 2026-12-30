# Layout editor — panel requirements

Status: done (PRD §5.23, §4). Panel id `layout`, component
`packages/client/src/panels/LayoutEditorPanel.tsx` rendering `ShellEditPanel` inside
the shell-layout provider. The declarative whole-shell tree
(`packages/client/src/lib/declarative-layout/whole-shell-layout-document.ts`)
expresses the full composition as data; renderer/profiles/
edit-mode-on-tree are PLAN TODO plan work.

## Purpose

The shell itself is editable: every chrome element movable,
removable and inspectable, and every window tiled or floating as
peers — one general layout system for every profile and user.

## Behaviour

- Shell layout edit mode: every element type movable between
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
- Default Dockflow layout: titlebar menubar, repo selector,
  separator, omnibar (location selector and chevron inside it), then
  the global toolbar, version and layout controls; pinned apps and
  file tree in the sidebar with the account menu at its bottom;
  git/setup/sync status and sidebar toggle in the statusbar. Every
  element stays movable and removable.
- Dockview workspace: split, float, maximise, drag tabs between the
  main area and a secondary panel area and a secondary sidebar edge
  area; `+` button and layout controls in every tab bar.
- Desktop window manager: first-class tiling (columns/rows/grid/
  main+stack/spiral/monocle, directional focus/swap/resize,
  equalize) and first-class floating (drag/resize, z-order,
  always-on-top, snap with preview, picture-in-picture,
  minimize/restore) as peers; tile⇄float preserves geometry;
  workspaces with per-workspace layout and tiling memory, overview,
  window rules, scratchpad; commands, keybindings and context menu
  for all of it.
- Pinned apps placement: sidebar, activity bar (any side), macOS
  floating dock, or Windows bottom activity bar as taskbar,
  drag-reorder, live switch, profile defaults as data.

## API / data

- Dockview layout blob: tRPC `layouts.get`/`layouts.save`
  (`packages/server/src/trpc.ts`) over the per-account `layouts` table,
  session-gated, optimistic concurrency via `baseUpdatedAt`,
  idempotent re-save; localStorage mirror, newer copy wins.
- Shell layout elements persist in the settings record
  (`general.shellLayout`) through the revisioned save queue;
  deterministic shell-layout ids keep saves stable.
- Profile layout layers are YAML in resource packs
  (`.data/resourcepacks/<pack>/`) mirrored per user by the
  `profiles` router (`packages/server/src/profiles.ts`); the settings record
  is the sync source of truth.
- Corrupt layout blobs are pruned, unknown panels skipped, reset
  closes all; saved pop-out layouts restore as floating windows.

## Configuration

- `settings.yaml` Layout section (sidebar, secondary areas, pinned
  apps, omnibar and button placement): profiles set these, user
  choices override, and an edited shell layout wins over the seed
  settings it replaces.
- Window rules (panel glob → floating/tiled/snap/always-on-top/
  workspace) edit in Appearance with a match tester.

## Invariants

- Tiling and floating are peers: switching modes preserves window
  identity, tabs and geometry memory.
- Placement settings seed the shell layout; once the user edits the
  layout, the layout wins — one source of truth at a time.
- Layout restore is fail-soft per panel and fail-honest overall:
  corrupt data prunes, it never blanks the shell.
- No profile special cases: VS Code/macOS/Windows/Dockflow looks are
  layer data over the same elements.

## Verification

- `.dev/scripts/e2e-default-layout.ts` checks the default layout;
  `.dev/scripts/client-smoke.ts` renders the signed-in shell with a clean
  console; unit tests run under `bun test ./.dev/tests/unit`.
- UI changes carry screenshots; drag interactions verify zero
  settings writes during drag, commit on release.

## Links

- PRD §4, §5.23: [`../../PRD.md`](../../PRD.md)
- Plans: [`../plans/desktop-tiling.md`](../plans/desktop-tiling.md),
  [`../plans/layout-edit-everything.md`](../plans/layout-edit-everything.md),
  [`../plans/declarative-layout.md`](../plans/declarative-layout.md),
  [`../plans/one-shell-sidebar.md`](../plans/one-shell-sidebar.md),
  [`../requirements/global-toolbar.md`](../requirements/global-toolbar.md)
- Decisions: [`../decisions/0003-dockview-layout.md`](../decisions/0003-dockview-layout.md),
  [`../decisions/0023-secondary-sidebar-edge-area.md`](../decisions/0023-secondary-sidebar-edge-area.md),
  [`../decisions/0025-pinned-apps-placement.md`](../decisions/0025-pinned-apps-placement.md),
  [`../decisions/0026-global-toolbar-focused-target.md`](../decisions/0026-global-toolbar-focused-target.md),
  [`../decisions/0027-async-ownership-save-queue-account-epoch.md`](../decisions/0027-async-ownership-save-queue-account-epoch.md)
- Sibling contracts: [`appearance.md`](appearance.md),
  [`settings.md`](settings.md)
