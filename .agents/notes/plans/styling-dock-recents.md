# Styling §N — dock recents, separator placement, taskbar labels mode

Status: done 2026-12-27 (branch `agent/styling-dock-recents`).
Checklist: `.agents/notes/requirements/styling-engine.md` §N.

## Contract

General customisation, no profile special cases; defaults reproduce
stock exactly (no recents section, separator before Settings only,
taskbar labels off).

- Settings (all theme-managed, in pinned-list `settingsKeys`):
  - `general.pinnedDockShowRecents` (boolean, default false): a
    recents/open-apps section after the pinned apps on the floating
    dock and horizontal activity bar — open panels that are not
    pinned, most-recently-activated first (`panelMru`), then remaining
    open panels in open order.
  - `general.pinnedDockRecentsCount` (number, default 3, 0–10): cap.
  - `general.pinnedDockSeparator` (select, default
    `before-settings`): `before-settings` | `before-recents` |
    `both` | `none`. A separator renders only where its section
    renders (no recents → no recents separator; Settings hidden →
    no settings separator).
  - `general.activityBarLabels` becomes a select:
    `never` (default) | `always` | `when-full`. Stored booleans from
    the old toggle resolve as true→`always`, false→`never`.
    `when-full` is the Windows combine behaviour: labels show while
    the labelled buttons fit the bar width and hide once the bar is
    full (pure estimate vs measured width).
- Pure engine `packages/client/src/lib/dock-recents/` (one function per file):
  `resolveDockRecents`, `resolveDockSeparators`,
  `resolveTaskbarLabelsMode`, `taskbarLabelsVisible`.
- Profile data: macOS ships recents on (count 3, separator `both`);
  Windows ships labels `when-full`. Any profile/user can do the same.
- Context menu: Dock submenu gains Recents toggle + separator
  placement choices; recents buttons share the pinned-app context
  target (Open/Pin via Unpin inverse is out of scope — Open works,
  move/unpin disable for unpinned ids).

## Verification

Unit tests `.dev/tests/unit/dock-recents.test.ts`: recents ordering/cap/
junk, separator matrix, labels mode legacy booleans + when-full
fit/full boundary, settings schema/defaults/profile data.
