# ADR-0025: Pinned apps placement (sidebar / activity bar / docks)

- Status: Accepted 2026-12-27
- Date: 2026-12-27

## Context

The maintainer: "the pinned apps should be an activity bar/dock it should be
able to be in the sidebar as we have it an activity bar like vscode
placement options and a dock either floating or on edge for windows
and mac". Layout themes/profiles (VS Code, macOS, Windows, Dockflow)
each imply a different home for pinned apps, and ultracustomizable is
the goal: placement is a user setting themes default, not a fork.

## Decision

One setting, `general.pinnedPlacement`:
`sidebar` (default) | `activity-bar` | `activity-bar-top` |
`activity-bar-bottom` | `hidden` | `dock-floating`. Companion
settings: `general.pinnedActivityBarSide` (left/right, independent of
the main sidebar side), `general.activityBarAlign` (start/centre) and
`general.activityBarStartButton` for horizontal bars,
`general.pinnedDockPosition` (bottom/left/right, floating dock),
`general.pinnedDockSize`, `general.pinnedDockMagnification` (floating
dock, macOS-style pointer falloff), `general.pinnedDockLabels`
(horizontal activity bar labels). The Windows taskbar is the bottom
activity bar (centred, start button, omnibar location `activity-bar`
for taskbar search, `--activitybar-*` geometry) — general
customisation only, no taskbar component; stored `dock-edge` values
migrate to `activity-bar-bottom`, and omnibar location `sidebar`
migrates to `activity-bar`.
All persist localStorage + Postgres per account like every setting and
apply live.

Surfaces share one implementation (`packages/client/src/components/PinnedApps.tsx`):
same button, git-changed badge, open dot, drag-reorder (HTML5, live
reorder + persist on drop), tooltips (`Tip`, side follows the edge),
and `data-highlight-active` so `appearance.highlightStyle` marks the
active app everywhere. Context actions register once from the
always-mounted host (`pinned-app` target: open, move earlier/later,
Placement submenu, unpin); pin/unpin from tabs stays in the global
menu. The vertical activity bar renders in the shell row at its edge
(DOM order chosen against the sidebar's row direction); horizontal
activity bars take flow space above/below the shell row (bottom =
taskbar); floating dock is a fixed overlay (z-40, below
menus/dialogs). Vertical surfaces pad by the inset titlebar/statusbar
heights so icons never sit in the menu/status rows.

Shell-layout integration: the `pinned-list` element remains the
sidebar surface; with a non-sidebar placement it renders nothing
outside edit mode and a labelled placeholder inside it, and the
edit-mode inspector for `pinned-list` carries placement/side/edge
selects. Dock/activity surfaces carry `data-shell-element="pinned-list"`
and an edit-mode outline.

Horizontal/hidden activity-bar placements are general options for
every profile; the fixed sidebar offsets by the horizontal bar height
(and by hidden titlebar/statusbar regions taking no offset) so it
never paints over chrome. Profile defaults
(`.data/resourcepacks/*/profiles/layout.yaml`): VS Code → activity bar (left), macOS →
floating dock (bottom, magnification, statusbar hidden), Windows →
bottom activity bar (centred, start button, omnibar in the bar,
titlebar+statusbar hidden via `hiddenRegions`), Dockflow/Claude/
ChatGPT → sidebar. User layer overrides like any stacked setting.

## Consequences

Pinned order/list is shared across surfaces; switching placement is
instant and lossless. The main sidebar keeps its other elements
(file section, account) in every placement. Known limits: drag
reorder is HTML5 drag (no touch long-press), magnification is
transform-only (dock does not reflow neighbours), and the floating
dock can overlap panel content by design (macOS behaviour).
