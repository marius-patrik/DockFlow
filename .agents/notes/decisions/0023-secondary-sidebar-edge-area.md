# ADR-0023: Secondary sidebar as a second Dockview edge area

- Status: Accepted 2026-12-27
- Date: 2026-12-27

## Context

The maintainer: "add a secondary sidebar same as the panel it should be a tab
area - allow switching it from left to right independent of main
sidebar location". The secondary panel already is a native Dockview
edge group; tabs drag between it and the main grid, header actions and
sash resizing are native, and the uniform-gap card CSS is generic over
`.dv-edge-group`.

## Decision

Generalise the secondary-panel machinery in `packages/client/src/lib/layout.ts` to two
parameterised edge areas (`EdgeArea`: panel + sidebar) instead of
duplicating it. The secondary sidebar is a left/right edge group
(`general.secondarySidebarSide`, default left; width
`general.secondarySidebarWidth`, default 280; toggle element
`secondary-sidebar-toggle`, seed/migration like the panel toggle;
`mod+alt+b`; View menu + context-menu View submenu + palette). Open
intent/size/side persist in the layout blob (`secondarySidebar` meta)
+ settings record, per account like the panel. Close-X closes all its
tabs and collapses it; generic opens target the last active area,
either edge area included.

Dockview allows ONE edge group per position (`addEdgeGroup` throws on
a duplicate), so panel and sidebar cannot share a side. Conflict
rule: the area being opened/moved takes its configured side and the
other flips to the opposite side (tabs/size/intent preserved, its
setting updated so the UI tells the truth); a straight side-swap
routes the panel through bottom temporarily. Shell-layout config
bumps to version 2 so the v1→v2 migration appends the new toggle to
existing custom layouts once (removing it afterwards sticks).

## Consequences

Both areas behave identically (drag, float, maximise, empty hint,
open-target routing) because they share one implementation. A user
who sets both areas to the same side sees the other area flip rather
than an error or a silently hidden area; settings descriptions say
so. Edge `initialSize` is inexact on right/bottom (off by the
collapsed-strip share), so `ensureAreaGroup` follows with exact
`setSize`.
