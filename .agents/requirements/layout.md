# Layout editor — Settings app view requirements <!-- req:layout-0001 -->

Status: done (PRD §5.23, §4). The Layout editor is not a panel: it is <!-- req:layout-0002 -->
the `layout-editor` view of the one Settings app (`settings`,
[settings.md](settings.md)), rendering `LayoutEditorPanel` /
`ShellEditPanel` (`plugins/layout/`) inside the shell-layout
provider. The declarative whole-shell tree
(`packages/client/src/lib/declarative-layout/`) expresses the full
composition as data: schema, parser, diagnostics, renderer,
edit mode on the tree, profiles-as-trees and shell rendering from
the resolved tree are implemented (contract below).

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
  `Cmd+Shift+L`, Preferences → Layout editor, the account menu,
  right-click on chrome, and the command palette. Entering edit mode
  opens the one Settings app at its Layout editor view — floating
  when it was not already open, revealed in place when it was;
  leaving edit mode closes it only when edit mode opened it.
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
  main-stack/main-bottom/center-main/bsp/spiral/monocle, directional
  focus/swap/resize, equalize) and first-class floating (drag/resize,
  z-order, always-on-top, snap with preview, picture-in-picture,
  minimize/restore) as peers; tile⇄float preserves geometry;
  workspaces with per-workspace layout and tiling memory, overview,
  window rules, scratchpad; commands, keybindings and context menu
  for all of it (exact contract below).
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
  workspace) edit in Preferences with a match tester.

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
- Contracts: one shell sidebar, desktop tiling and declarative <!-- req:layout-0029 -->
  layout below; [`layout-edit-everything.md`](layout-edit-everything.md),
  [`../requirements/global-toolbar.md`](../requirements/global-toolbar.md)
- Decisions: [`../decisions/0003-dockview-layout.md`](../decisions/0003-dockview-layout.md), <!-- req:layout-0030 -->
  [`../decisions/0023-secondary-sidebar-edge-area.md`](../decisions/0023-secondary-sidebar-edge-area.md),
  [`../decisions/0025-pinned-apps-placement.md`](../decisions/0025-pinned-apps-placement.md),
  [`../decisions/0026-global-toolbar-focused-target.md`](../decisions/0026-global-toolbar-focused-target.md),
  [`../decisions/0027-async-ownership-save-queue-account-epoch.md`](../decisions/0027-async-ownership-save-queue-account-epoch.md)
- Sibling contracts: [`appearance.md`](appearance.md), <!-- req:layout-0031 -->
  [`settings.md`](settings.md)

## One shell sidebar — exact contract <!-- req:layout-0032 -->

There is one primary shell sidebar with one position, one width and <!-- req:layout-0033 -->
one visibility, all layer-adjustable:

- position: `appearance.sidebarPosition` (`left` | `right`, default <!-- req:layout-0034 -->
  `right`);
- width: `appearance.sidebarWidth` (default 256, slider 180–480, <!-- req:layout-0035 -->
  step 4; content column), plus the rail width theme var
  `--activitybar-width` when the rail section is shown;
- visibility: `appearance.sidebarCollapsed` (default `false`; <!-- req:layout-0036 -->
  expanded / icon rail) and the shell-layout `hiddenRegions:
  ['sidebar']` layer value (content column hidden; a rail section
  remains as the collapsed sidebar). Zen mode hides it like all
  chrome.

The pinned-apps activity rail is a section of that sidebar, not a <!-- req:layout-0037 -->
separate surface: `general.pinnedPlacement: 'activity-bar'` (default
`sidebar`) renders the rail inside `AppSidebar`, ordered by
`general.activityBarSide` (`left` | `right`, default `left`: rail on
the window edge or the content edge of the primary sidebar).
Collapsing the sidebar collapses to the rail; hiding the content
region leaves the rail as the collapsed sidebar. Account/settings
render once (in the rail foot when the rail is shown and the shell
layout has no account element, else in the content column).

The secondary sidebar is independent: its own side <!-- req:layout-0038 -->
(`general.secondarySidebarSide`, `left` | `right`, default `left`)
and width (`general.secondarySidebarWidth`, default 280, range
160–640), inside the main card. Opening it shows it on its configured
side and leaves the primary sidebar open on its side — primary-right
+ secondary-left shows both at once. Side/width settings apply live, <!-- req:layout-0039 -->
including over a restored layout blob; side-conflict flips write <!-- req:layout-0040 -->
`general.secondarySidebarSide`.

No profile special cases: profiles express rail/content/hidden purely <!-- req:layout-0041 -->
as layer data (`general.pinnedPlacement`, `general.activityBarSide`,
`appearance.sidebar*`, `general.secondarySidebar*`, shell-layout
`hiddenRegions`).

Resolver: `packages/client/src/lib/shell-sidebar/resolve-shell-sidebar.ts` <!-- req:layout-0042 -->
(pure, unit-tested) maps settings + secondary-open state to the
primary `{ side, contentWidth, rail, railOnWindowEdge, content:
'shell' | 'hidden', expanded }` plus the independent secondary
`{ secondarySide, secondaryContentWidth, secondaryOpen }`.
`AppSidebar` consumes it; `packages/client/src/lib/layout/edge-areas.ts`
reads the secondary side/width settings for the Dockview edge group.

Migration: stored shell layouts and profile layers keep working <!-- req:layout-0043 -->
unchanged (`pinned-list` in the sidebar region still renders the list
for `sidebar` placement and stays a placeholder for rail placement).
A layout blob saved with the secondary group on the primary's side
reconciles to `general.secondarySidebarSide` on load (`reconcileArea`:
the location setting wins over the blob). ChatGPT-style layers
(`hiddenRegions: ['sidebar']` + `activity-bar`) show the rail alone
as the primary sidebar.

## Desktop tiling and floating windows — exact contract <!-- req:layout-0044 -->

First-class tiling AND first-class floating — both peers, neither a <!-- req:layout-0045 -->
fallback. Status: implemented slices 1–13 below (engine, workspaces,
rules, presets, display zones, focus policy, modal modes, stacking,
exact partition), unit-tested; live-view acceptance is claimed only
where named elsewhere.

### Window model <!-- req:layout-0046 -->

One system, two placement modes. A window is a Dockview group (a tab <!-- req:layout-0047 -->
stack). Every window is in exactly one mode at a time and can move
between modes without losing identity, tabs, or geometry memory:

<!-- req:layout-0048 -->

```ts
type WindowMode = 'tiled' | 'floating' | 'edge' | 'minimized';
interface WindowInfo {
  groupId: string; panelIds: string[]; activePanelId: string | null;
  mode: WindowMode;            // grid | floating | edge area | minimized
  rect: WindowRect | null;     // viewport coords
  alwaysOnTop: boolean;        // floating peers only (tiled are in-flow)
  workspaceId: string;
}
interface WindowRect { x: number; y: number; width: number; height: number }
```

- Tiled: window lives in the main grid; a tiling layout assigns it a <!-- req:layout-0049 -->
  rect; splits are resizable; gaps/borders from theme vars.
- Floating: window lives in the viewport overlay; drag by header, <!-- req:layout-0050 -->
  resize any edge/corner (Dockview native), z-order raise/lower,
  always-on-top, snap to halves/quarters/full, picture-in-picture
  size.
- Edge: secondary panel/sidebar areas — a third peer, unchanged. <!-- req:layout-0051 -->
- Minimized: window hidden, listed in the overview + window switcher <!-- req:layout-0052 -->
  + restore command; geometry/mode remembered for restore. <!-- req:layout-0053 -->
- Tile ⇄ float toggle preserves the other mode's geometry: floating <!-- req:layout-0054 -->
  geometry is remembered per panel (`windows.floatGeometry` in the
  layout blob) and restored on re-float; tiling re-enters the grid.
- Multi-window per panel type: panels with instance ids (editor <!-- req:layout-0055 -->
  files, browser pages, documents, search editors) are
  multi-instance; singleton panels are one window by design (opening
  reveals it).

### Tiling layouts, keyboard, snap <!-- req:layout-0056 -->

Pure geometry engine (`packages/client/src/lib/window-manager/`): <!-- req:layout-0057 -->
given window count, area rect, gap and main ratio, compute rects + a
split tree Dockview can realise. Layouts: `columns`, `rows`, `grid`,
`main-stack` (master + stack, ratio adjustable), `main-bottom`
(master + bottom row), `center-main` (centred master, side stacks;
two windows degrade to main-stack), `bsp` (balanced binary-space
partition: halve the window set, axis starts on the area's longer
side and alternates by depth, split tree mirrors rects exactly),
`monocle` (all windows tabbed/full), `spiral` (dwindle: alternating
splits, each new window halves the last). Applying a layout rearranges
grid windows into the split tree and sets sizes from computed rects;
floating/edge windows are untouched. `tileAllPanels` first splits tab
stacks into one window per panel, then applies the layout. Exact
partition: `splitEvenly` rounds boundaries cumulatively so
parts+gaps sum to the area exactly; nested BSP/spiral never drift
past the edge and the spiral tail is never negative (gap shrinks in
tiny areas). Invariant test
`.dev/tests/unit/tiling-rects-exact.test.ts` (9 layouts × counts
1–24 × gaps × odd areas). Persisted layout ids validate via
`isTilingLayoutId`; all layouts flow through `TILING_LAYOUTS`, so the
cycle command, overview picker, per-workspace memory, presets and
window rules pick them up with no new surface.

Keyboard/commands (keybinding registry, rebindable): directional <!-- req:layout-0058 -->
focus/swap/move (`mod+alt+arrows` focus, `mod+alt+shift+arrows`
swap), resize split (`mod+alt+ctrl+arrows`), equalize, cycle layout,
toggle float, snap left/right/top/bottom/quarters/full,
minimize/restore, always-on-top, picture-in-picture, workspace
create/switch 1–9/move-window-to-workspace, overview. All are
palette/omnibar commands (`window.*`, `workspace.*`) and context-menu
window actions. Bindings and defaults are general customisation
data; profiles ship defaults in their layers.

Snap zones: dragging a floating window to a viewport edge/corner <!-- req:layout-0059 -->
shows a preview overlay (theme vars `--window-snap-*`, motion tokens,
reduced-motion safe); releasing snaps to half/quarter/full. Keyboard
snap is the same geometry engine (`snapRect`).

### Workspaces and windows meta <!-- req:layout-0060 -->

`windows` meta in the layout blob (localStorage + Postgres per <!-- req:layout-0061 -->
account, same sync as the layout itself):

<!-- req:layout-0062 -->

```ts
interface WorkspaceMeta {
  id: string; name: string;
  blob: LayoutBlob;            // that workspace's full layout
}
interface WindowsMeta {
  workspaces: WorkspaceMeta[]; activeWorkspaceId: string;
  floatGeometry: Record<string, WindowRect>;   // per panel id
  alwaysOnTop: string[];                        // panel ids
  minimized: Array<{ panelId: string; mode: 'tiled'|'floating';
                     rect: WindowRect | null }>;
  tilingLayout: TilingLayoutId;   // active slot mirror; slot also stores it
  rules: WindowRule[];            // see window-rules.ts
}
```

Switching saves the current layout into its workspace slot and loads <!-- req:layout-0063 -->
the target's. Move-window-to-workspace removes the panel here and
records it to open there on arrival. Overview (exposé) shows every
window (tiled, floating, minimized) + workspace cards; the alt-tab
MRU switcher includes floating windows because it keys on panels, not
grid position. Each workspace slot remembers its tiling layout
(switching restores it; a legacy global seeds slots); overview
workspace cards carry live mini-map thumbnails (active = live rects,
inactive = extracted from the slot's serialised layout,
`workspace-minimap.ts`).

### Settings and theme vars <!-- req:layout-0064 -->

Settings (theme-managed, profile layers ship defaults): <!-- req:layout-0065 -->
`general.tilingLayout` (default `grid`), `general.windowSnapEnabled`
(default `true`; keyboard snap commands work either way),
`general.windowGap` (px, default 0, range 0–64; 0 keeps the shell
spacing token as the only separation), `general.mainStackRatio`
(percent, default 55, range 20–80), `general.windowFocusMode`
(`click` | `sloppy` | `strict`, default `click`),
`general.windowAutoRaiseDelayMs` (default 250, range 0–2000, step
50; 0 raises immediately). Theme vars: `--window-gap`,
`--window-border-width`, `--window-snap-background`,
`--window-snap-border`, `--window-overview-*`. Gap ownership follows
the shell spacing contract: one owner per junction, gap = the token
unless the user overrides.

No new dependency: Dockview natively provides grid splits/sashes, <!-- req:layout-0066 -->
floating groups with edge/corner resize + drag, edge groups,
maximize, tab drag between groups with drop indicators, and
serialisation; the desktop layer is geometry/policy (layouts, snap,
focus, swap, workspaces, z-order) as pure functions over Dockview's
API. A tiling library replacing Dockview, or a WM library duplicating
Dockview floating, are both rejected.

### Implemented behaviour beyond the base slice <!-- req:layout-0067 -->

- Drag a tiled window by empty header space onto another tiled window <!-- req:layout-0068 -->
  to swap (dashed preview) or to an edge to snap-float (snap
  preview); floating resize/move by keyboard clamped on-screen
  (`resize-window-rect.ts`, `window.move-*` commands).
- Window rules (`window-rules.ts`): exact/glob panel match, most <!-- req:layout-0069 -->
  specific wins; mode floating|tiled, optional snap zone,
  always-on-top, workspace; persisted in the windows meta, applied on
  panel open, set/cleared from context menu + `window.rule-*`
  commands. Editor UI (Settings → Window rules): full CRUD over glob
  match/mode/snap zone/always-on-top/workspace, reorder for
  tie-breaking, match tester showing the winning rule, validation for
  empty/duplicate match and snap-on-tiled; same data the context menu
  and commands write, EN/CS/SK.
- Workspace management (`workspace-ops.ts`): rename in overview, <!-- req:layout-0070 -->
  reorder, next/previous switching with wrap (`mod+ctrl+arrows`),
  move-window-to-adjacent-and-follow (`mod+ctrl+shift+arrows`),
  delete clears rule workspace refs instead of retargeting. Floating
  arrangement (`floating-arrange.ts`): cascade all floating windows,
  centre active, cycle floating focus both ways
  (`window.cascade-floating` / `centre-floating` /
  `cycle-floating(-reverse)`).
- Desktop ops (`desktop-ops.ts`): sticky windows (panel follows <!-- req:layout-0071 -->
  across workspaces, `window.toggle-sticky` mod+alt+s, overview
  badge), show-desktop (minimize all visible / restore exactly those,
  `window.show-desktop` mod+alt+d), duplicate active workspace (same
  layout, inserted after source, `workspace.duplicate`), arrange
  floating windows in a viewport grid
  (`window.arrange-floating-grid`). Meta carries `sticky` +
  `showDesktopRestore`, parsed defensively.
- Scratchpad / special workspace (`scratchpad.ts`): <!-- req:layout-0072 -->
  `window.scratchpad-send` (mod+alt+shift+s, context menu) hides a
  window away; `window.scratchpad-toggle` (mod+alt+`) shows the
  longest-waiting entry as a centred floating peer over any workspace,
  repeated toggles cycle through all entries, sending a shown entry
  hides it, `window.scratchpad-remove` returns it to normal. Entries
  (panel, geometry, shown) persist in windows meta; overview lists
  hidden scratchpad windows with a badge and click-to-show.
- Named layout presets (`layout-presets.ts`): save the current <!-- req:layout-0073 -->
  arrangement as a named snapshot (auto-named "Layout N", same name
  overwrites, cap 24, persisted in windows meta), apply to the active
  workspace (arrangement + tiling layout restored), rename/delete;
  overview preset cards with mini-maps + save button,
  `window.save-layout-preset` / `window.apply-layout-preset-1..9`
  commands (rebindable).
- Display zones (`display-zones.ts`): virtual monitors inside the <!-- req:layout-0074 -->
  viewport (single/halves/thirds/quadrants/main+side, persisted in
  windows meta, overview picker). Floating windows snap to a zone
  (`window.snap-to-display-1..4`) and move between zones preserving
  relative position/size (`window.move-to-next/previous-display`,
  mod+alt+shift+[/]); tiled windows snap-float into the adjacent zone.
- Focus policy + history (`focus-policy.ts`): <!-- req:layout-0075 -->
  `general.windowFocusMode` click|sloppy|strict (theme-managed,
  overview picker + Settings, `window.cycle-focus-mode`): sloppy
  focus-follows-mouse keeps focus over empty desktop, strict clears
  it; dragging never steals focus; hover-focused floating windows
  autoraise after `general.windowAutoRaiseDelayMs` (cancelled on
  pointer leave). Focus history (cap 50, recorded on activation,
  forward branch truncates, closed panels skipped/pruned) navigable
  with `window.focus-back`/`-forward` (mod+alt+, / .).
- Modal move/resize modes (`window-mode.ts`): i3-style keyboard modes <!-- req:layout-0076 -->
  (`window.move-mode` mod+alt+shift+m, `window.resize-mode`
  mod+alt+shift+r, rebindable): arrows/hjkl nudge repeatedly (fine
  16px, Shift coarse 64px), Tab switches move<->resize, Enter/Escape
  exits, other keys swallowed while the mode owns the keyboard; move
  translates floating windows and swaps tiled windows with the
  directional neighbour, resize grows floating rect / tiled split.
  Mode follows its window if focus drifts, exits if it closes; badge
  indicator while active, EN/CS/SK. Transient state, not persisted.
- Floating stacking order (`stacking-order.ts`): z-order as persisted <!-- req:layout-0077 -->
  data (windows meta `stackingOrder`, bottom → top): raise/lower swap
  with the neighbour (`window.raise`/`lower` mod+alt+PageUp/PageDown),
  bring-to-front/send-to-back (`window.bring-to-front`/`send-to-back`
  mod+alt+shift+PageUp/PageDown), context-menu window actions,
  overview stack position readout EN/CS/SK. Always-on-top windows
  form a band above every normal window, ordered among themselves;
  raising a normal window never crosses into that band. Activation
  brings a window to the front of its band; new windows join on top,
  stale keys prune on normalisation.

## Declarative layout JSON — exact contract <!-- req:layout-0078 -->

The layout is a JSON file: composition is fully declarable, the app <!-- req:layout-0079 -->
ships the elements it is made from. Status: schema + parser +
diagnostics + v8 seed and the whole-shell tree are in
`packages/client/src/lib/declarative-layout/` (sidebar/secondary
splits, pinned placements, inset/full bars, floating omnibar/dock,
overlay layer, placement settings as recorded migration seeds, hidden
surfaces detached losslessly). The renderer
(`components/declarative-layout/LayoutNodeView.tsx`:
containers/splits/elements/window-area, when-clauses,
`$setting:`/`$context:` bindings, unknown-element placeholder in edit
mode) and edit mode on the tree (`edit-layout-document.ts`
add/move/remove/restore/props, catalogue with every panel as
`panel:<id>`, editor section in the layout panel persisting
`general.declarativeLayout` per account) are built and unit-tested.
Profiles-as-trees is wired lib-level: `layoutDocumentFromProfileLayer`
resolves any profile layout layer (explicit `root`, stored
`general.declarativeLayout` tree, or settings + v8 regions derived to
the whole-shell tree), `patchLayoutDocument` /
`stackProfileLayoutLayers` give extends stacking with patch-by-id,
`profileSettingsFromLayoutDocument` persists a tree through the
settings record, and `general.declarativeLayout` is theme-managed so
profile switches capture/restore it per profile. Builtin
`layout.yaml` files ship explicit `root` trees, and the shell renders
from the resolved tree (`components/declarative-layout/DeclarativeShell.tsx`
+ `resolve-declarative-shell.ts`): `general.declarativeShellRenderer` <!-- req:layout-0080 -->
(default `auto`) is `auto` (stored tree while its surface plan <!-- req:layout-0081 -->
matches live placement settings, derived tree when they diverge),
`tree` (stored tree wins; layout-editor edits select it) or `legacy`
(pre-tree arrangement), with total fallback to the derived
whole-shell tree for absent/malformed/window-less trees.

Not yet implemented (contract below is the target, live remainders <!-- req:layout-0082 -->
owned by issue #1696): breakpoint variants in the renderer, panels
as elements placeable outside the window area (`panel:<id>` is in
the edit-mode catalogue today but renders as a labelled placeholder
outside the Dockview tab area), placement-settings retirement into
tree seeds, and catalogue generation from the registry
(`layout.schema.json` + `$schema` in layout files, generated docs
page, MCP `layout.elements` tool — none of these exists in code
today; the edit-mode palette is the only generated catalogue
surface). Do not read those clauses below as shipped behaviour.

Layout has no VS Code equivalent, so `layout.json` is a Dockflow <!-- req:layout-0083 -->
format in the same spirit: plain JSON, settings keys inside it stay
VS Code-style dotted keys.

### Principle and the three layers <!-- req:layout-0084 -->

The app ships elements (a registry of components with declared props) <!-- req:layout-0085 -->
and a renderer. Everything about composition — what exists, where,
nested in what, sized how, visible when — is data in `layout.json`.
No shell structure is hardcoded in components: a different arrangement
is a different tree, never a code branch.

1. Structure — `layout.json`: the tree. Shipped by profiles, editable <!-- req:layout-0086 -->
   by the user (edit mode / JSON), diffed against the profile base
   like every other theme layer (defaults → stack → user diff).
2. State — runtime geometry/session: open panels/tabs, split sizes <!-- req:layout-0087 -->
   the user dragged, collapsed rails, floating rects, active panel.
   Persisted per account (layout blob + localStorage); never written
   back into `layout.json`. The tree declares defaults and constraints
   (default size, min/max, collapsible); state records current values.
3. Settings — behaviour/appearance values (`appearance.density`, <!-- req:layout-0088 -->
   `editor.fontSize`, …) stay in settings layers. Elements bind to
   them; the tree does not duplicate them. Placement settings that
   only encode structure (`appearance.sidebarPosition`,
   `general.pinnedPlacement`, `general.omnibarLocation`,
   `appearance.titlebarPlacement`, …) are legacy seeds: read during
   migration, then derived from / replaced by the tree.

### Schema <!-- req:layout-0089 -->

<!-- req:layout-0090 -->

```jsonc
{
  "kind": "layout",
  "version": 1,
  "label": "VS Code layout",
  "root": { /* LayoutNode tree */ },
  "settings": { /* non-structural settings this layer sets */ }
}
```

<!-- req:layout-0091 -->

```ts
type LayoutNode =
  | ElementNode      // leaf: one registered element
  | ContainerNode    // row | column | stack | grid | overlay
  | SplitNode        // resizable panes (sidebar/main, secondary areas)
  | WindowAreaNode;  // the Dockview tiling/floating surface

interface ElementNode {
  element: string;              // registry id, e.g. "omnibar", "panel:files"
  id?: string;                  // stable instance id (default: element@path)
  props?: Record<string, Json>; // validated against the registry prop schema
  size?: SizeSpec;
  when?: string;                // when-clause over context keys
  style?: ElementStyle;         // bg/padding/radius/opacity (as v8)
}

interface ContainerNode {
  container: 'row' | 'column' | 'stack' | 'grid' | 'overlay';
  id?: string;
  children: LayoutNode[];
  gap?: SizeToken;              // default: --shell-spacing (one owner rule)
  align?: 'start' | 'center' | 'end' | 'stretch';
  size?: SizeSpec;
  when?: string;
  variants?: BreakpointVariant[]; // alternate subtree/props under a width
}

interface SplitNode {
  split: 'horizontal' | 'vertical';
  id: string;                   // state key for dragged sizes
  panes: { node: LayoutNode; size: SizeSpec; collapsible?: CollapseSpec }[];
}

interface SizeSpec {
  basis?: string;               // 'auto' | '256px' | '38%' | token name
  grow?: number; shrink?: number;
  min?: string; max?: string;
}
```

Rules: <!-- req:layout-0092 -->

- Data only. Props are JSON values validated against the element's <!-- req:layout-0093 -->
  prop schema. No functions, no expressions beyond two binding forms:
  `"$setting:appearance.density"` and `"$context:activePanel"` —
  resolved by the renderer, re-render on change. Anything richer is a
  new element or a new prop, i.e. a general capability.
- `when` clauses reuse the keybinding when-clause language/context <!-- req:layout-0094 -->
  keys (`packages/client/src/lib/keybindings.ts`): `"sidebarVisible"`,
  `"activePanel == 'editor'"`, `"width < 900"`. One language
  everywhere.
- Breakpoint variants are part of the schema: a container declares <!-- req:layout-0095 -->
  `{ "maxWidth": 900, "props": {…} }` or an alternate `children`
  list, and the renderer picks by measured width (renderer support
  not yet implemented — live remainder in #1696).
- Unknown elements/props never crash: an unknown element renders a <!-- req:layout-0096 -->
  labelled placeholder in edit mode and nothing in normal mode, and
  is reported in the layout diagnostics. Unknown props are preserved
  on round-trip (forward compatibility).
- Stable ids: instance ids are React keys and state keys; missing ids <!-- req:layout-0097 -->
  derive deterministically from tree path (regenerated ids remount
  the shell).
- Versioned + migrated: `version` with a pure migration chain <!-- req:layout-0098 -->
  (junk-tolerant parse at the boundary, caps on depth/node count).

### Element registry <!-- req:layout-0099 -->

One registry is the single source for renderer, edit mode, <!-- req:layout-0100 -->
validation, docs and MCP, extending `SHELL_ELEMENTS`
(`packages/client/src/lib/shell-layout.ts`):

<!-- req:layout-0101 -->

```ts
interface ElementDef {
  id: string;                    // 'omnibar', 'pinned-list', 'panel:files'
  label: string; description: string;
  category: 'chrome' | 'navigation' | 'status' | 'panel' | 'content' | 'primitive';
  props: PropSchema;             // JSON-schema subset: type/enum/default/range
  singleton?: boolean;           // default true; spacer/separator/label multi
  placement?: {                  // constraints the editor enforces
    parents?: ContainerKind[];   // e.g. file-tree only in a column
    orientation?: 'horizontal' | 'vertical' | 'any';
  };
  defaultSize?: SizeSpec;
  settingsKeys?: string[];       // Configure… surface
  component: LazyComponent;      // code side; never serialised
}
```

- Everything is an element: the shell elements, plus `window-area` <!-- req:layout-0102 -->
  (Dockview grid + floating layer), `pinned-list` in all its
  placements (activity bar / dock / sidebar list become container +
  props), `sidebar-section`, `account-menu`, `welcome`
  (empty-workspace surface), `notifications`, `dialog-host`,
  `coach-marks`, and every panel as `panel:<id>` in the catalogue.
- Primitives: `spacer`, `separator`, `label`, `icon-button` <!-- req:layout-0103 -->
  (command-bound: `{ "command": "workbench.action.…" }`), `group`
  (titled collapsible section). Command-bound primitives make menus/
  toolbars declarable too, converging with the context-menu config.
- The catalogue is generated from the registry: edit-mode palette <!-- req:layout-0104 -->
  (implemented), and — not yet implemented, owned by #1696 — a JSON
  schema file for editors (`layout.schema.json`, `$schema` in every
  layout file), a generated docs page, and an MCP tool
  (`layout.elements`) so agents compose layouts through the same
  contract.
- Registration is the extension point: a new feature ships an element <!-- req:layout-0105 -->
  def + component and is immediately placeable in any profile/user
  layout with zero shell changes. No element reads the active profile
  id.

### Renderer, profiles, migration <!-- req:layout-0106 -->

- Recursive `LayoutNodeView`: containers → flex/grid/overlay divs with <!-- req:layout-0107 -->
  the spacing-token ownership rules (gap belongs to the container,
  padding to the element, never both); splits → resizable panes
  writing sizes to state; `window-area` → the existing Dockview wiring
  unchanged inside. Subscriptions are per-binding: a `$setting:` /
  `when` change re-renders only the bound node, never the shell.
- Edit mode operates on the tree: drag elements between containers, <!-- req:layout-0108 -->
  inspector generated from the prop schema, add/remove from the
  catalogue, JSON view of the user diff. Every edit writes the diff
  layer, not the profile file.
- Fallback: an invalid/absent tree renders the built-in Dockflow tree <!-- req:layout-0109 -->
  (itself just the dockflow profile's layout, bundled) — the app never
  composes itself into a blank screen; a "reset layout" command always
  exists in the palette/menubar regardless of tree.
- Each profile layout layer is `{ kind, version, root, settings }`: <!-- req:layout-0110 -->
  the full explicit tree for that look (VS Code: activity bar column +
  sidebar split + titlebar row + statusbar row; macOS: dock overlay +
  no statusbar node at all — absence, not a hidden-region flag;
  ChatGPT: rail + sidebar + centred window-area; XP: taskbar row with
  start element). A region that should not render is simply not in
  the tree; edit mode can re-add it from the catalogue.
- Stacking/inheritance: `extends` stacks parents first; a child layer <!-- req:layout-0111 -->
  may replace the whole `root` or patch subtrees by node id
  (`"patch": { "sidebar": {…} }`). User tweaks are the diff vs the
  resolved stack base, same as colour/settings layers; switching
  profiles captures/restores per profile with no leakage.
  Import/export: layout JSON joins the profile zip; a standalone
  `layout.json` can be imported/applied like a theme file.
- Migration is seeded, not big-bang: the tree renderer renders <!-- req:layout-0112 -->
  titlebar/statusbar/sidebar from a tree generated from the v8 config
  (`general.shellLayout` regions → three container nodes, behaviour
  identical, v8 parse/migrations stay as the seed); the whole-shell
  tree adds sidebar split, pinned placements, secondary areas,
  window-area and overlays as nodes with placement settings as
  migration seeds; built-in profiles ship explicit trees; edit mode
  operates on the tree with the catalogue palette and JSON diff view.
  User layouts saved under v8 migrate losslessly (regions, instances,
  styles, hidden regions → omitted nodes with the elements preserved
  in a `detached` list so unhiding/editing can restore them).
