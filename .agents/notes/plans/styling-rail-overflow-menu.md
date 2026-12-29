# Styling §N — rail overflow menu mode

Status: built (2026-12-27), merge pending. Checklist: `.agents/notes/requirements/styling-engine.md` §N
"Rail overflow behaviour var (scroll / shrink / overflow menu)" —
scroll and shrink landed earlier; this slice adds the menu mode.

## Contract

- `general.railOverflow` gains `menu` (theme-managed setting, stock
  default stays `scroll`; profiles ship any mode as layout data — no
  profile special cases). Settings select gains "Overflow menu".
- Pure engine `packages/client/src/lib/dock-rail/partition-rail-overflow.ts`:
  `partitionRailOverflow({ ids, activeId, available, itemExtent, gap,
  reserved }) -> { visible, overflow }`.
  - Everything fits: all visible, no overflow button, no slot reserved.
  - Otherwise one slot is reserved for the overflow button and the
    tail moves into `overflow`, order preserved.
  - The active panel is always visible: if it would overflow it swaps
    with the last visible slot (and takes its place in the menu).
  - Degenerate inputs (zero/negative extent, no space) keep at least
    the overflow button reachable; junk numbers resolve to safe values.
- `resolveRailOverflow` accepts `menu`; unknown values stay `scroll`.
- Surfaces (shared `PinnedApps.tsx`): vertical activity bar,
  horizontal activity bar/taskbar, floating dock. Each measures its
  rail axis (ResizeObserver) only in menu mode; scroll/shrink render
  exactly as before. The overflow button (chevron/ellipsis per axis)
  opens a dropdown listing overflowed panels with icon, title, badge
  and active state; choosing one opens/focuses it. Recents and the
  account/settings buttons stay outside the partition (reserved
  extent accounts for them where they share the axis).
- Overflow button geometry/colours chain to the surface vars
  (`--activitybar-*` / `--dock-*`); no new theme vars needed.
- i18n: `shell.railOverflowMore` EN/CS/SK for the button label.

## Verification

Unit tests for the partition engine + resolver + settings option;
Biome error-level clean; bun-build syntax for PinnedApps.
