# One shell sidebar

> **Superseded in part (Patrik 2026-12-28):** the secondary sidebar is
> independent of the primary — own side/width/visibility
> (`general.secondarySidebarSide/Width`); primary right + secondary
> left both stay open, opening the secondary never closes/swaps the
> primary. The rail-as-section contract below still stands.


## Why there were two

The shell grew three independently positioned/visible sidebar surfaces:

1. `AppSidebar` — the shell-layout `sidebar` region (pinned list, lower
   section, account menu), positioned/sized by
   `appearance.sidebarPosition` / `appearance.sidebarWidth` /
   `appearance.sidebarCollapsed`.
2. `PinnedActivityBar` — rendered by `App` as its own surface beside the
   sidebar when `general.pinnedPlacement` is `activity-bar`, with its own
   side (`general.activityBarSide`), width (`--activitybar-width`) and
   visibility (always on, even when the sidebar region is hidden or
   collapsed). It also duplicates account/settings at its foot.
3. The Dockview secondary-sidebar edge group — its own side
   (`general.secondarySidebarSide`, default left, opposite the default
   right main sidebar), width (`general.secondarySidebarWidth`) and
   visibility, inside the main card.

So a profile/user could see an activity rail, a shell sidebar and a
secondary tab sidebar at once: two (or three) sidebars duplicating shell
navigation, each adjustable in a different place.

## Contract: one sidebar slot

- There is **one shell sidebar** with one position, one width and one
  visibility, all layer-adjustable:
  - position: `appearance.sidebarPosition` (`left` | `right`)
  - width: `appearance.sidebarWidth` (content column), plus the rail
    width theme var `--activitybar-width` when the rail section is shown
  - visibility: `appearance.sidebarCollapsed` (expanded / icon rail)
    and the shell-layout `hiddenRegions: ['sidebar']` layer value
    (content column hidden; a rail section remains as the collapsed
    sidebar). Zen mode hides it like all chrome.
- The pinned-apps **activity rail is a section of that sidebar**, not a
  separate surface: `general.pinnedPlacement: 'activity-bar'` renders
  the rail inside `AppSidebar` (order from `general.activityBarSide`:
  rail on the window edge or the content edge of the one sidebar).
  Collapsing the sidebar collapses to the rail; hiding the content
  region leaves the rail as the collapsed sidebar. Account/settings render once (in the rail foot when
  the rail is shown and the shell layout has no account element, else
  in the content column).
- The **secondary sidebar is the same slot's tab content**: opening it
  swaps the sidebar content column for the Dockview tab area at the
  same side and width; the shell content column returns when it closes.
  The rail stays. Legacy `general.secondarySidebarSide/Width` values
  are migration fallbacks only — the canonical layer keys above win,
  and side/width changes write the canonical keys.
- No profile special cases: profiles express rail/content/hidden purely
  as layer data (`general.pinnedPlacement`, `general.activityBarSide`,
  `appearance.sidebar*`, shell-layout `hiddenRegions`).

## Resolver

`src/lib/shell-sidebar/resolve-shell-sidebar.ts` (pure, unit-tested)
maps settings + secondary-open state to
`{ side, contentWidth, rail, railFirst, content: 'shell' | 'tabs' | 'hidden', collapsed }`.
`App`, `AppSidebar` and `src/lib/layout.ts` consume it; nothing else
positions a sidebar surface.

## Migration

- Stored `general.secondarySidebarSide/Width`: read once as fallback
  when the canonical keys are absent; never written again.
- Stored shell layouts and profile layers keep working unchanged:
  `pinned-list` in the sidebar region still renders the list for
  `sidebar` placement and stays a placeholder for rail placement.
- ChatGPT-style layers (`hiddenRegions: ['sidebar']` +
  `activity-bar`) now show the rail alone as the one sidebar instead
  of a rail beside a hidden sidebar.
