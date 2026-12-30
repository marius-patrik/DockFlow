# ADR-0007: Hook/contribution systems; content-only panels

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

The maintainer: panels/apps are content-focused; tools must not become secondary headers/toolbars inside panels, or every app invents its own chrome.

## Decision

Registries the active panel contributes to: toolbar (`packages/client/src/lib/toolbar.ts`), context-menu contributions, keybinding registry (rebindable), custom tooltips (`Tip.tsx`, never native `title=`), omnibar contributions (ADR-0008). Apps may have sidebars consistent with the main sidebar. Save via File menu/Cmd+S.

## Consequences

One consistent chrome; panels stay content. Contribution wiring is invisible when broken (stale HMR) — features need discoverable entry points (menus/palette) too.

## Amendment (2026-12-29)

The global toolbar is the default titlebar surface for panel tools (ADR-0026); it is configurable, and when the global toolbar is not placed, apps get their own. User-visible naming: Agent, Preferences/Appearance.
