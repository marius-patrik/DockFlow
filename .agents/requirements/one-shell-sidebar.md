# One shell sidebar <!-- req:one-shell-sidebar-0001 -->

Preserved contract detail (former plan: one-shell-sidebar.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:one-shell-sidebar-0002 -->

## Why there were two <!-- req:one-shell-sidebar-0003 -->

The shell grew three independently positioned/visible sidebar surfaces: <!-- req:one-shell-sidebar-0004 -->

1. `AppSidebar` — the shell-layout `sidebar` region (pinned list, lower <!-- req:one-shell-sidebar-0005 -->
   section, account menu), positioned/sized by
   `appearance.sidebarPosition` / `appearance.sidebarWidth` /
   `appearance.sidebarCollapsed`.
2. `PinnedActivityBar` — rendered by `App` as its own surface beside the <!-- req:one-shell-sidebar-0006 -->
   sidebar when `general.pinnedPlacement` is `activity-bar`, with its own
   side (`general.activityBarSide`), width (`--activitybar-width`) and
   visibility (always on, even when the sidebar region is hidden or
   collapsed). It also duplicates account/settings at its foot.
3. The Dockview secondary-sidebar edge group — its own side <!-- req:one-shell-sidebar-0007 -->
   (`general.secondarySidebarSide`, default left, opposite the default
   right main sidebar), width (`general.secondarySidebarWidth`) and
   visibility, inside the main card.

So a profile/user could see an activity rail, a shell sidebar and a <!-- req:one-shell-sidebar-0008 -->
secondary tab sidebar at once: two (or three) sidebars duplicating shell
navigation, each adjustable in a different place.

## Contract: one primary sidebar, independent secondary <!-- req:one-shell-sidebar-0009 -->

- There is **one primary shell sidebar** with one position, one width <!-- req:one-shell-sidebar-0010 -->
  and one visibility, all layer-adjustable:
  - position: `appearance.sidebarPosition` (`left` | `right`, default right) <!-- req:one-shell-sidebar-0011 -->
  - width: `appearance.sidebarWidth` (content column), plus the rail <!-- req:one-shell-sidebar-0012 -->
    width theme var `--activitybar-width` when the rail section is shown
  - visibility: `appearance.sidebarCollapsed` (expanded / icon rail) <!-- req:one-shell-sidebar-0013 -->
    and the shell-layout `hiddenRegions: ['sidebar']` layer value
    (content column hidden; a rail section remains as the collapsed
    sidebar). Zen mode hides it like all chrome.
- The pinned-apps **activity rail is a section of that sidebar**, not a <!-- req:one-shell-sidebar-0014 -->
  separate surface: `general.pinnedPlacement: 'activity-bar'` renders
  the rail inside `AppSidebar` (order from `general.activityBarSide`:
  rail on the window edge or the content edge of the primary sidebar).
  Collapsing the sidebar collapses to the rail; hiding the content
  region leaves the rail as the collapsed sidebar. Account/settings render once (in the rail foot when
  the rail is shown and the shell layout has no account element, else
  in the content column).
- The **secondary sidebar is independent**: its own <!-- req:one-shell-sidebar-0015 -->
  side (`general.secondarySidebarSide`, default left) and width
  (`general.secondarySidebarWidth`), inside the main card. Opening it
  shows it on its configured side and leaves the primary sidebar open
  on its side — primary-right + secondary-left shows both at once.
  Side/width settings apply live, including over a restored layout
  blob; side-conflict flips write `general.secondarySidebarSide`.
- No profile special cases: profiles express rail/content/hidden purely <!-- req:one-shell-sidebar-0016 -->
  as layer data (`general.pinnedPlacement`, `general.activityBarSide`,
  `appearance.sidebar*`, `general.secondarySidebar*`, shell-layout
  `hiddenRegions`).

## Resolver <!-- req:one-shell-sidebar-0017 -->

`packages/client/src/lib/shell-sidebar/resolve-shell-sidebar.ts` (pure, unit-tested) <!-- req:one-shell-sidebar-0018 -->
maps settings + secondary-open state to the primary
`{ side, contentWidth, rail, railOnWindowEdge, content: 'shell' | 'hidden', expanded }`
plus the independent secondary
`{ secondarySide, secondaryContentWidth, secondaryOpen }`.
`AppSidebar` consumes it; `packages/client/src/lib/layout/edge-areas.ts` reads the
secondary side/width settings for the Dockview edge group.

## Migration <!-- req:one-shell-sidebar-0019 -->

- Stored shell layouts and profile layers keep working unchanged: <!-- req:one-shell-sidebar-0020 -->
  `pinned-list` in the sidebar region still renders the list for
  `sidebar` placement and stays a placeholder for rail placement.
- A layout blob saved with the secondary group on the primary's side <!-- req:one-shell-sidebar-0021 -->
  reconciles to `general.secondarySidebarSide` on load
  (`reconcileArea`: the location setting wins over the blob).
- ChatGPT-style layers (`hiddenRegions: ['sidebar']` + <!-- req:one-shell-sidebar-0022 -->
  `activity-bar`) show the rail alone as the primary sidebar.
