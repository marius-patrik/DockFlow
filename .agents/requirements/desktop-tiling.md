# Desktop tiling + floating windows — plan & contract <!-- req:desktop-tiling-0001 -->

Preserved contract detail (former plan: desktop-tiling.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:desktop-tiling-0002 -->

Status: slices 1-13 merged; slice 14 (native multi-monitor) is next. The maintainer: "make the tiling work like <!-- req:desktop-tiling-0003 -->
a proper desktop" + clarification: **first-class tiling AND first-class
floating — both peers, neither a fallback.**

## Window model (the contract) <!-- req:desktop-tiling-0004 -->

One system, two placement modes. A **window** is a Dockview group (a tab <!-- req:desktop-tiling-0005 -->
stack, like a browser window with tabs). Every window is in exactly one
mode at a time and can move between modes without losing identity, tabs,
or geometry memory:

<!-- req:desktop-tiling-0006 -->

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

- **Tiled**: window lives in the main grid; a tiling layout assigns it a <!-- req:desktop-tiling-0007 -->
  rect; splits are resizable; gaps/borders from theme vars.
- **Floating**: window lives in the viewport overlay; drag by header, <!-- req:desktop-tiling-0008 -->
  resize any edge/corner (Dockview native), z-order raise/lower,
  always-on-top, snap to halves/quarters/full, picture-in-picture size.
- **Edge**: secondary panel/sidebar areas (existing) — a third peer, <!-- req:desktop-tiling-0009 -->
  unchanged.
- **Minimized**: window hidden, listed in the overview + window switcher <!-- req:desktop-tiling-0010 -->
  + restore command; geometry/mode remembered for restore. <!-- req:desktop-tiling-0011 -->
- Tile ⇄ float toggle preserves the other mode's geometry: floating <!-- req:desktop-tiling-0012 -->
  geometry is remembered per panel (`windows.floatGeometry` in the
  layout blob) and restored on re-float; tiling re-enters the grid.
- Multi-window per panel type: panels with instance ids (editor files, <!-- req:desktop-tiling-0013 -->
  browser pages, documents, search editors) already multi-instance;
  singleton panels are one window by design (opening reveals it).

## Tiling layouts <!-- req:desktop-tiling-0014 -->

Pure geometry engine (`packages/client/src/lib/window-manager/`): given window count, <!-- req:desktop-tiling-0015 -->
area rect, gap and main ratio, compute rects + a split tree Dockview can
realise. Layouts: `columns`, `rows`, `grid`, `main-stack` (master +
stack, ratio adjustable), `main-bottom` (master + bottom row),
`center-main` (centred master, side stacks), `bsp` (balanced
binary-space partition), `monocle` (all windows tabbed/full),
`spiral` (dwindle: alternating splits, each new window halves the last).
Applying a layout rearranges grid windows into the split tree and sets
sizes from computed rects; floating/edge windows are untouched (peers,
not conscripts). `tileAllPanels` first splits tab stacks into one
window per panel, then applies the layout.

## Keyboard / commands (keybinding registry, rebindable) <!-- req:desktop-tiling-0016 -->

Directional focus/swap/move (`mod+alt+arrows` focus, <!-- req:desktop-tiling-0017 -->
`mod+alt+shift+arrows` swap), resize split (`mod+alt+ctrl+arrows`),
equalize, cycle layout, toggle float, snap left/right/top/bottom/
quarters/full, minimize/restore, always-on-top, picture-in-picture,
workspace create/switch 1–9/move-window-to-workspace, overview.
All are palette/omnibar commands (`window.*`, `workspace.*`) and
context-menu window actions. No profile special cases: bindings and
defaults are general customisation data; profiles ship defaults in
their layers (e.g. macOS/Windows snap defaults, VS Code monocle-ish).

## Snap zones <!-- req:desktop-tiling-0018 -->

Dragging a floating window to a viewport edge/corner shows a preview <!-- req:desktop-tiling-0019 -->
overlay (theme vars `--window-snap-*`, motion tokens, reduced-motion
safe); releasing snaps to half/quarter/full. Keyboard snap is the same
geometry engine (`snapRect`).

## Workspaces (virtual desktops) <!-- req:desktop-tiling-0020 -->

`windows` meta in the layout blob (localStorage + Postgres per account, <!-- req:desktop-tiling-0021 -->
same sync as the layout itself):

<!-- req:desktop-tiling-0022 -->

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
  rules: WindowRule[];            // slice 2, see window-rules.ts
}
```

Switching saves the current layout into its workspace slot and loads <!-- req:desktop-tiling-0023 -->
the target's. Move-window-to-workspace removes the panel here and
records it to open there on arrival. Overview (exposé) shows every
window (tiled, floating, minimized) + workspace cards; alt-tab MRU
switcher already exists (`MruSwitcher`) and includes floating windows
because it keys on panels, not grid position.

## Settings / theme vars (general customisation) <!-- req:desktop-tiling-0024 -->

Settings (theme-managed, profile layers ship defaults): <!-- req:desktop-tiling-0025 -->
`general.tilingLayout`, `general.windowSnapEnabled`,
`general.windowGap` (px, default = spacing token multiple),
`general.mainStackRatio`. Theme vars: `--window-gap`,
`--window-border-width`, `--window-snap-background`,
`--window-snap-border`, `--window-overview-*`. Gap ownership follows
the shell spacing contract: one owner per junction, gap = the token
unless the user overrides.

## Dependency decision <!-- req:desktop-tiling-0026 -->

No new dependency. Dockview 8.11 natively provides grid splits/sashes, <!-- req:desktop-tiling-0027 -->
floating groups with edge/corner resize + drag, edge groups, maximize,
tab drag between groups with drop indicators, and serialisation. The
missing desktop layer is geometry/policy (layouts, snap, focus, swap,
workspaces, z-order) — pure functions over Dockview's API, which is
exactly what `packages/client/src/lib/window-manager/` is. A tiling library (e.g.
react-mosaic, golden-layout) would replace Dockview and lose edge
groups/floating/serialisation compatibility; a WM library for floating
(e.g. react-rnd) duplicates Dockview floating. Both rejected.

## Slices <!-- req:desktop-tiling-0028 -->

1. **This slice**: engine + layouts applied to grid, directional <!-- req:desktop-tiling-0029 -->
   focus/swap/resize/equalize, float toggle w/ geometry memory, snap
   (keyboard + drag preview), minimize/restore, always-on-top, PiP,
   workspaces + move-to-workspace, overview overlay, commands +
   context menu + settings + i18n EN/CS/SK, unit tests.
2. **This slice**: per-workspace tiling layout memory (each slot <!-- req:desktop-tiling-0030 -->
   remembers its layout; switching restores it, legacy global seeds
   slots) + overview workspace cards with live mini-map thumbnails
   (active = live rects, inactive = extracted from the slot's
   serialised layout, `workspace-minimap.ts`), drag tiled window by
   empty header space onto another tiled window to swap (dashed
   preview) or to an edge to snap-float (snap preview), floating
   resize/move by keyboard clamped on-screen (`resize-window-rect.ts`,
   `window.move-*` commands), window rules (`window-rules.ts`:
   exact/glob panel match, most specific wins; mode floating|tiled,
   optional snap zone, always-on-top, workspace; persisted in the
   windows meta, applied on panel open, set/cleared from context menu
   + `window.rule-*` commands). <!-- req:desktop-tiling-0031 -->
3. **This slice**: window-rules editor UI (Settings → Window rules: <!-- req:desktop-tiling-0032 -->
   full CRUD over glob match/mode/snap zone/always-on-top/workspace,
   reorder for tie-breaking, match tester showing the winning rule,
   validation for empty/duplicate match and snap-on-tiled; same data
   the context menu and `window.rule-*` commands write, EN/CS/SK).
4. **This slice**: workspace management (rename in overview, <!-- req:desktop-tiling-0033 -->
   reorder, next/previous switching with wrap `mod+ctrl+arrows`,
   move-window-to-adjacent-and-follow `mod+ctrl+shift+arrows`,
   delete clears rule workspace refs instead of retargeting;
   `workspace-ops.ts`) + floating arrangement (cascade all floating
   windows, centre active, cycle floating focus both ways;
   `floating-arrange.ts`, `window.cascade-floating` /
   `centre-floating` / `cycle-floating(-reverse)` commands).
5. **This slice**: desktop ops (`desktop-ops.ts`) — sticky windows <!-- req:desktop-tiling-0034 -->
   (panel follows across workspaces, `window.toggle-sticky`
   mod+alt+s, overview badge), show-desktop (minimize all visible /
   restore exactly those, `window.show-desktop` mod+alt+d),
   duplicate active workspace (same layout, inserted after source,
   `workspace.duplicate`), arrange floating windows in a viewport
   grid (`window.arrange-floating-grid`). Meta gains `sticky` +
   `showDesktopRestore`, parsed defensively.
6. **This slice**: scratchpad / special workspace (`scratchpad.ts`) <!-- req:desktop-tiling-0035 -->
   — send a window to the scratchpad (`window.scratchpad-send`
   mod+alt+shift+s, context menu) and it hides away; toggle
   (`window.scratchpad-toggle` mod+alt+`) shows the longest-waiting
   entry as a centred floating peer over any workspace, repeated
   toggles cycle through all entries, sending a shown entry hides
   it, `window.scratchpad-remove` returns it to normal. Entries
   (panel, geometry, shown) persist in windows meta; overview lists
   hidden scratchpad windows with a badge and click-to-show.
7. **This slice**: named layout presets (`layout-presets.ts`) — <!-- req:desktop-tiling-0036 -->
   save the current arrangement as a named snapshot (auto-named
   "Layout N", same name overwrites, cap 24, persisted in windows
   meta), apply it to the active workspace (arrangement + tiling
   layout restored), rename/delete; overview preset cards with
   mini-maps + save button, `window.save-layout-preset` /
   `window.apply-layout-preset-1..9` commands (rebindable).
8. **This slice**: display zones (`display-zones.ts`) — virtual <!-- req:desktop-tiling-0037 -->
   monitors inside the viewport (single/halves/thirds/quadrants/
   main+side, persisted in windows meta, overview picker). Floating
   windows snap to a zone (`window.snap-to-display-1..4`) and move
   between zones preserving relative position/size
   (`window.move-to-next/previous-display`, mod+alt+shift+[/]);
   tiled windows snap-float into the adjacent zone. This is the
   multi-monitor move semantic ahead of native displays.
9. **This slice**: focus policy + history (`focus-policy.ts`) — <!-- req:desktop-tiling-0038 -->
   `general.windowFocusMode` click|sloppy|strict (theme-managed,
   overview picker + Settings, `window.cycle-focus-mode`): sloppy
   focus-follows-mouse keeps focus over empty desktop, strict clears
   it; dragging never steals focus; hover-focused floating windows
   autoraise after `general.windowAutoRaiseDelayMs` (default 250,
   cancelled on pointer leave). Focus history (cap 50, recorded on
   activation, forward branch truncates, closed panels skipped/
   pruned) navigable with `window.focus-back`/`-forward`
   (mod+alt+, / .).
10. **This slice**: modal move/resize modes (`window-mode.ts`) — <!-- req:desktop-tiling-0039 -->
    i3-style keyboard modes (`window.move-mode` mod+alt+shift+m,
    `window.resize-mode` mod+alt+shift+r, rebindable): arrows/hjkl
    nudge repeatedly (fine 16px, Shift coarse 64px), Tab switches
    move<->resize, Enter/Escape exits, other keys swallowed while
    the mode owns the keyboard; move translates floating windows
    and swaps tiled windows with the directional neighbour (peers,
    same gesture), resize grows floating rect / tiled split. Mode
    follows its window if focus drifts, exits if it closes; badge
    indicator while active, EN/CS/SK. Transient state, not persisted.
11. **This slice**: floating stacking order (`stacking-order.ts`) — <!-- req:desktop-tiling-0040 -->
    z-order as persisted data (windows meta `stackingOrder`,
    bottom -> top) instead of an unbounded counter: raise/lower
    swap with the neighbour (`window.raise`/`lower`
    mod+alt+PageUp/PageDown), bring-to-front/send-to-back
    (`window.bring-to-front`/`send-to-back` mod+alt+shift+PageUp/
    PageDown), context-menu window actions, overview stack
    position readout EN/CS/SK. Always-on-top windows form a band
    above every normal window, ordered among themselves; raising a
    normal window never crosses into that band. Activation brings
    a window to the front of its band; new windows join on top,
    stale keys prune on normalisation.
12. **This slice**: three more tiling layouts in the same engine — <!-- req:desktop-tiling-0041 -->
    `bsp` (balanced binary-space partition: halve the window set,
    axis starts on the area's longer side and alternates by depth,
    split tree mirrors rects exactly), `center-main` (main centred
    at `mainStackRatio`, remaining windows alternate left/right
    stacks outward; two windows degrade to main-stack), and
    `main-bottom` (main on top, stack as a bottom row). All flow
    through `TILING_LAYOUTS`, so cycle command, overview picker,
    per-workspace memory, presets and window rules pick them up
    with no new surface; persisted ids validate via
    `isTilingLayoutId` as before.
13. **This slice**: exact tiling partition — `splitEvenly` rounds <!-- req:desktop-tiling-0042 -->
    boundaries cumulatively so parts+gaps sum to the area exactly;
    nested BSP/spiral no longer drift past the edge, spiral tail
    never negative (gap shrinks in tiny areas). Invariant test
    `.dev/tests/unit/tiling-rects-exact.test.ts` (9 layouts x counts
    1-24 x gaps x odd areas).
14. Next: multi-monitor/Tauri native window parity when desktop <!-- req:desktop-tiling-0043 -->
    build lands.
