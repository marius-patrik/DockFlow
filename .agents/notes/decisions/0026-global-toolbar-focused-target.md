# ADR-0026: Global toolbar in the titlebar, driven by focused target

- Status: Accepted 2026-12-27
- Date: 2026-12-27

## Context

The maintainer: "there should be a global toolbar component placed in the
titlebar by default that all tabs use based on focused target never
have toolbars in tabs". The toolbar hook registry (ADR-0007) already
collected per-panel actions and the `toolbar-actions` shell element
rendered them, but no default layout or profile placed the element, so
panel actions were invisible; contributions keyed on the active panel
only, with no layer for the thing focused inside a panel; and Browser,
Document (mode bar + WYSIWYG formatting bar) and PDF still carried
in-panel bars. Plan + contract: `.agents/notes/requirements/global-toolbar.md`.

## Decision

One component, `GlobalToolbar` (`packages/client/src/components/GlobalToolbar.tsx`),
rendered by the `toolbar-actions` shell-layout element (id kept for
persisted layouts, label "Global toolbar"). It sits at the right of
the titlebar in the default layout and in every built-in profile, and
stays movable/removable in shell-layout edit mode. Saved layouts
migrate once (shell-layout version 2 → 3 appends it to the titlebar
when placed nowhere; later removal sticks). Rendering: target chip,
icon buttons with `Tip` tooltips, separators, checked = pressed state,
submenu dropdowns, measured overflow into a "More actions" menu, and
`general.toolbarLabels` (icons | icons-labels, theme-stack managed).

Two contribution layers merge in `packages/client/src/lib/toolbar.ts`:

- Panel layer: `useToolbarContributions(panelId, …)` — the active
  panel's `actions` (toolbar), `menus`, `context`, `status`.
- Focused-target layer: `useToolbarFocus({ panelId, key, type, label,
  actions })` (`packages/client/src/lib/toolbar-focus.ts`) from the component owning
  selection state. One target at a time (most recent identity wins),
  cleaned up on unmount/clear, invisible while its panel is inactive.
  Focused actions render first; an id in both layers renders once,
  from the focused layer. Palette/keybinding run-by-id see the merged
  set.

Panels are content-only: Browser nav row, Document mode bar, WYSIWYG
formatting bar (now the document-text focused target with checked
states, style/alignment/table submenus) and PDF page bar (page/zoom/
highlight-colour submenus) moved into contributions; status readouts
(URL, counts, save state, page) are `status` items. Sidebars,
composers, find bars, pagination footers and canvas palettes/
inspectors stay as content. Focused targets wired: selected file/
folder, database grid cell, diagram node/edge/selection, git change,
document text. GitHub disconnect and Git refresh became contributions;
the GitHub identity row is text-only.

## Consequences

Every tab's tools are in one predictable place and follow focus inside
the tab; panels gain vertical space and lose duplicated chrome. New
panels register contributions + a focused target instead of building
bars. `.dev/scripts/toolbar-focus-smoke.ts` covers registry merge rules;
verify picks it up with the other smoke tests.

## Amendment (2026-12-29)

Current titlebar order: location selector + chevron as part of the omnibar after the separator, then the global toolbar; host selector lives in the account menu. The global toolbar placement is configurable — when it is not placed, apps get their own toolbar.
