---
title: Shell requirements
status: implemented
updated: 2026-12-29
# req:shell-0001
---

# Shell <!-- req:shell-0002 -->

Status: implemented. The dockable workspace, chrome, contribution <!-- req:shell-0003 -->
systems, window manager, and layout editing described here are live in
the client (PRD §4); the declarative layout tree (schema, renderer,
profiles-as-trees, shell rendering) is implemented, with the exact
contract in [layout.md](layout.md).

## Purpose <!-- req:shell-0004 -->

One desktop-style workspace holds every app: a unified chrome surface <!-- req:shell-0005 -->
(sidebar, titlebar, statusbar) around a rounded inset main card, with
content-focused panels and tools in the chrome. Form follows function:
every surface earns its shape from its job, and every element is
movable, removable, and configurable through general mechanisms.

## Behaviour and interfaces <!-- req:shell-0006 -->

- The registered panel set is the `PANEL_IDS` registry <!-- req:shell-0007 -->
  (`packages/client/src/lib/layout/panel-ids.ts`); the tab-group `+` menu, command
  palette, and context-menu View → Panels all enumerate the same
  catalogue. Dynamic tabs add per-file editor, per-page browser,
  search-editor, extra terminal, and per-file document tabs.
- Dockview provides split, float, maximise, and drag between the main <!-- req:shell-0008 -->
  area, a secondary panel area (`mod+j`), and a secondary sidebar edge
  area (`mod+alt+b`); each area's close-X closes its tabs and
  collapses it, and a same-side conflict flips the other area.
- A desktop window manager offers tiling (columns/rows/grid/main-stack/ <!-- req:shell-0009 -->
  main-bottom/center-main/bsp/spiral/monocle, directional
  focus/swap/resize, equalize) and floating
  (drag/resize, z-order, always-on-top, snap with preview,
  picture-in-picture, minimize/restore) as peers; tile⇄float preserves
  geometry. Workspaces carry per-workspace layout and tiling memory,
  an overview with mini-map thumbnails, window rules (panel glob →
  placement, applied on open), sticky windows, show-desktop,
  duplicate workspace, and a scratchpad workspace.
- Panels carry content only. Tools register through contribution <!-- req:shell-0010 -->
  systems: the global toolbar (`toolbar-actions` shell element,
  focused-target actions first, then the active panel's actions),
  target-aware context menus, the rebindable keybinding registry with
  when-clauses, custom tooltips, and omnibar contributions driven by
  the active panel. `Cmd+K` opens the global palette; `mod+l` focuses
  the omnibar; Escape returns. `mod+w` (`window.close-panel`, rebindable)
  closes the active tab through the same dirty/terminal confirms as the
  tab close button: native Tauri delivers Cmd/Ctrl+W (the macOS menu
  carries no predefined Close Window item, so Cmd+W never closes the
  window), a normal browser tab reserves Cmd/Ctrl+W for itself so the
  web default is `mod+alt+w` (with `mod+w` still accepted where a
  browser delivers it, e.g. app window/fullscreen), and a macOS
  terminal keeps Ctrl+W for shell word-erase while Cmd+W closes.
- Default layout: titlebar menubar, repo selector, separator, omnibar <!-- req:shell-0011 -->
  (location selector and chevron inside it), global toolbar, version,
  layout controls; pinned apps and file tree in the sidebar with the
  account menu at its bottom; git/setup/sync status and the sidebar
  toggle in the statusbar. The host selector lives in the account menu
  and is placeable as a shell element instead.
- Shell layout edit mode moves element types between shell bars, <!-- req:shell-0012 -->
  with an inspector, add-element palette, and reset; it is reachable
  from the View menu, `Cmd+Shift+L`, Appearance, the account menu,
  right-click on chrome, and the palette. Every bar is an instance
  of one generic container definition (titlebar, the toolbar bar
  below it in the Dockflow profile, status bar, sidebar, activity
  bar): users add any number of further bar instances at the top,
  bottom, left or right, rename and reorder them within their
  placement, hide or remove them, and move the activity bar to any
  edge; items are per-instance and persist in the layout config.
  Empty and hidden bars render nothing outside edit mode and stay
  drop targets inside it, in both the declarative tree and the
  legacy arrangement; moving a bar drops items its new orientation
  cannot host, so the live layout is what reload keeps.
- Pinned apps place in the sidebar, an activity bar on any edge, a <!-- req:shell-0013 -->
  macOS-style floating dock, or a Windows-style bottom taskbar, with
  drag-reorder and live switching. There is one primary shell sidebar
  (one position/width/visibility; the activity rail is a section of
  it) and an independent secondary sidebar — exact contract in
  [layout.md](layout.md). The sidebar collapses to a centred icon
  rail and sits left or right.
- Clipboard cut/copy/paste/select-all appears in right-click menus <!-- req:shell-0014 -->
  everywhere with correct enablement, plus a persisted history manager
  (`mod+shift+v`); sensitive copies stay out of history.
- Save runs through the File menu and Cmd+S. Panel error boundaries <!-- req:shell-0015 -->
  contain failures, corrupt or unknown panels in saved layouts are
  skipped, and right-clicking a non-active tab acts on that tab.

## Data and persistence <!-- req:shell-0016 -->

Layout, workspace, pinned apps, window rules, and shell-element <!-- req:shell-0017 -->
placement persist in localStorage and Postgres per account; the newer
copy wins on sign-in. Layout remember/recover prunes corrupt blobs,
reset closes all, and saved pop-out layouts restore as floating
windows. Saves go through the revisioned save queue with account-epoch
guards (see [data-server-api.md](data-server-api.md)). Dragging writes
to the DOM per frame and commits state once on release.

## Configuration <!-- req:shell-0018 -->

Everything visual and behavioural is configurable through the settings <!-- req:shell-0019 -->
schema and theme registry (see
[settings-theme.md](settings-theme.md)): `general.panelToolbar`
(auto/always/never — an app renders its own toolbar only when the
global toolbar is not placed or visible), `general.appSearchInputs`
as a preference separate from the omnibar (every app search input is
the one `AppSearchInput` component — same icon, inset and text size
on Explorer, Search, Database, Repository, Keychain, Problems and
Preferences; search-match highlighting is the one global `mark`
mechanism driven by the `--search-match-*` theme tokens),
`general.omnibarLocationSelector`, omnibar placement and backdrop, tab
shape, highlight style, density, sidebar side and width (180–480),
secondary-area side/width/toggle location, and motion. Profiles set
defaults as data; no profile gets special-case components.

## Invariants and security <!-- req:shell-0020 -->

- One uniform spacing token (`--shell-spacing`) governs every gap, <!-- req:shell-0021 -->
  with one owner per container and per junction; tab style chooses
  shape only and one highlight token drives every active indication.
- Explorer file/folder context menus keep primary verbs top-level <!-- req:shell-0022 -->
  and collect secondary actions into New/Organize/Music submenus
  (default grouping only; `general.contextMenu` regroups freely,
  panel contributions duplicating target actions are deduped and the
  rest collect into the Panel submenu). Sections, groups, group order
  and file/folder defaults are defined once in the canonical registry
  (`packages/lib/src/context-menu-registry.ts`); GlobalContextMenu,
  Explorer grouping, the Preferences catalogue and the Dockflow
  profile `context-menu.yaml` derive from it. The Dockflow profile
  does not append the shell Window/Layout/View/App submenus to
  file/folder menus (re-showable via `general.contextMenu`), and menu
  width comes from the `--context-menu-*` theme tokens. Explorer file names
  left-align with their icon in tree, gallery and columns rows.
- One button system and exactly three adjustable icon-size tokens <!-- req:shell-0023 -->
  serve the whole UI; animated icons respect reduced motion.
- The titlebar carries no decorative window-control buttons, and <!-- req:shell-0024 -->
  shared dialogs are in-app prompt/confirm and DatePicker.
- Bar width pressure lands on flexible absorbers only: the shell <!-- req:shell-0042 -->
  element registry declares which elements shrink below content
  (omnibar, command centre, global toolbar, window title, spacer,
  file tree); every other element keeps its intrinsic width in the
  titlebar/statusbar, in stored layouts and in declarative rows, so
  fixed labels (menubar, repo selector, Dockflow version readout)
  never truncate or paint over a neighbour, and the omnibar minimum
  width yields to its allocated width under pressure.
- Context-menu customisation transforms hook contributions; it never <!-- req:shell-0025 -->
  invents actions, and clipboard actions always render at the root.
- Shell state is per account: a different account never sees another <!-- req:shell-0026 -->
  account's layout, recents, or clipboard history.

## Verification <!-- req:shell-0027 -->

`bun run verify` covers the shell through unit tests (highlight token, <!-- req:shell-0028 -->
raw buttons, panel icons, icon-size tokens), the headless geometry
probe asserting junctions against the spacing token per built-in
profile, e2e flows, and screenshots for UI changes. Live verification
is the signed-in client with every panel rendering and a clean
console.

## Links <!-- req:shell-0029 -->

- Product: [PRD §4–§5](../PRD.md); rules: [AGENTS.md](../AGENTS.md); <!-- req:shell-0030 -->
  work list: GitHub issues
- Decisions: [ADR-0003 Dockview](../decisions/0003-dockview-layout.md), <!-- req:shell-0031 -->
  [ADR-0007 contribution systems](../decisions/0007-hook-contribution-systems.md),
  [ADR-0008 omnibar](../decisions/0008-omnibar-contributions.md),
  [ADR-0009 spacing token](../decisions/0009-unified-chrome-spacing-token.md),
  [ADR-0010 tab vs highlight](../decisions/0010-tab-shape-vs-highlight.md),
  [ADR-0020 clipboard](../decisions/0020-clipboard-system.md),
  [ADR-0023 secondary sidebar](../decisions/0023-secondary-sidebar-edge-area.md),
  [ADR-0025 pinned placement](../decisions/0025-pinned-apps-placement.md),
  [ADR-0026 global toolbar](../decisions/0026-global-toolbar-focused-target.md)
- Contracts: desktop tiling, declarative layout and one shell <!-- req:shell-0032 -->
  sidebar in [layout.md](layout.md);
  [global-toolbar](../requirements/global-toolbar.md),
  [layout-edit-everything](layout-edit-everything.md),
  [motion-and-focus](../requirements/motion-and-focus.md)
- Sibling contracts: [settings-theme.md](settings-theme.md), <!-- req:shell-0033 -->
  [data-server-api.md](data-server-api.md),
  [quality-ci.md](quality-ci.md)

## Plan-converted requirements (2026-12-30) <!-- req:shell-0034 -->

Converted from the diagram-cursor half of <!-- req:shell-0035 -->
`.agents/requirements/cursors-deeplinks-verification.md` (#1088 two-window,
#1091 cursor relay; deep links are in
[custom-links.md](custom-links.md)).

### Diagram cursor presence <!-- req:shell-0036 -->

Contracts: `plugins/diagram/functions/diagram-cursors/` + <!-- req:shell-0037 -->
`packages/server/src/diagram-cursors/relay-hub.ts`.

- [x] Two windows on the real `BroadcastChannel` transport <!-- req:shell-0038 -->
  (`DIAGRAM_CURSOR_CHANNEL`), each applying frames with the exact
  `DiagramCursorLayer` rules (parse, leave-filter / upsert with
  self + document + stale filtering): presence both ways, name and
  flow position intact, self never rendered, colour stable per peer,
  initials from the name, move updates in place, a peer on another
  document stays invisible, leave removes the peer, a vanished peer
  is stale-pruned.
- [x] The same presence through the real server relay hub: delivered <!-- req:shell-0039 -->
  to the room peer with the session display name restamped (a frame
  cannot impersonate), never echoed to the sender, socket close
  broadcasts leave, empty room dropped.
- [x] Agent-closable evidence runs anywhere in the unit gate: <!-- req:shell-0040 -->
  `bun run verify:cursors-deeplinks`
  (`.dev/scripts/verify-cursors-deeplinks.ts`, core
  `.dev/scripts/cursors-deeplinks-harness.ts`, gate
  `.dev/tests/unit/verify-cursors-deeplinks.test.ts`) proves the
  above through the real modules.
- [ ] Live two-window verification: same diagram in two real <!-- req:shell-0041 -->
  signed-in browser windows on the serving host (second window a
  second account or browser profile for a distinct name/colour);
  window B shows one peer cursor chip
  (`data-testid="diagram-peer-cursor"`) tracking A in flow space
  through pan/zoom, label = name (initials with
  `diagram.cursorLabel=initials`), colour stable across moves, A
  never shows its own cursor; a different diagram in a third window
  shows no cursor in A/B; closing A removes its cursor promptly
  (pagehide leave), never a ghost beyond
  `diagram.cursorStaleSeconds`; `diagram.shareCursor` off in A stops
  B seeing A, `diagram.realtimeCursors` off in B renders no peers.
  Screenshot evidence of the rendered peer cursor in the maintainer
  view is the pass condition.
