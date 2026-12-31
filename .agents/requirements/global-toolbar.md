# global toolbar

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Positive statements only; this file is the contract the code is built against.

## Goal

One global toolbar component serves every tab. Its contents follow the
focused target: the active panel's tools, plus contextual actions for
the thing focused inside that panel (editor selection, grid cell,
diagram node, selected file, …). Panels are content-only while the
global toolbar is visible; when it is not (titlebar hidden, or the
toolbar element not placed in a visible region) every panel renders
its own toolbar from the same registry. The
default Dockflow layout hides the titlebar and puts the sidebar toggle
at the right edge of the status bar, so panel toolbars are its norm.

## Current state found by audit (2026-12-27)

- The toolbar hook registry (`packages/client/src/lib/toolbar.ts`) already collects
  per-panel `menus` / `actions` / `context` / `status` contributions and
  the shell renders the active panel's set.
- The `toolbar-actions` shell element renders `actions` as icon buttons,
  and shell-layout edit mode can place it in any region — but the default
  layout and every built-in profile omit it, so panel actions are
  invisible until the user adds the element by hand.
- Contributions key on the active panel only; there is no focused-target
  layer inside a panel.
- In-panel toolbars that remain: Browser slim nav row, Document mode
  bar, PDF page bar (inside Document). Everything else already registers
  contributions.

## Contract

### 1. The component

- `GlobalToolbar` (`packages/client/src/components/GlobalToolbar.tsx`) is the single
  toolbar surface. The shell-layout element id stays `toolbar-actions`
  (persisted layouts keep working); its label is "Global toolbar".
- Default placement: titlebar, right side (after menubar / header
  omnibar, before location-seeded extras). Movable to statusbar/sidebar
  in shell-layout edit mode like every element; removable there. The
  default layout hides the titlebar region (elements stay placed;
  unhiding restores menubar + global toolbar) unless a location
  setting seeds an element into the header.
- Every built-in profile layout (`.data/resourcepacks/*/profiles/layout.yaml`) places it in
  the titlebar.
- Saved layouts migrate once: shell-layout config version 2 → 3 appends
  `toolbar-actions` to the titlebar when it is placed nowhere; removing
  it afterwards sticks (same pattern as the secondary-sidebar toggle).
- Rendering: icon buttons with `Tip` tooltips (label + shortcut),
  `separatorBefore` dividers, `checked` = pressed/highlight state,
  `submenu` actions open a dropdown, disabled state honoured.
  Overflow: buttons that do not fit collapse into a "More actions"
  dropdown (measured with ResizeObserver, transform-free). In
  shell-layout edit mode an empty toolbar shows a placeholder so the
  element stays findable.
- Settings: `general.toolbarLabels` (`icons` default | `icons-labels`)
  shows text labels next to icons. Live-applied, persisted per account.
- Panel fallback: `PanelToolbar` (same file) renders at the top of
  every panel (wrapper in `packages/client/src/lib/layout/panel-registry.ts`, all panel components
  incl. dynamic editor/document/browser) when
  `isShellElementVisible(layout, 'toolbar-actions')` is false.
  `general.panelToolbar` (`auto` default | `always` | `never`,
  theme-managed) controls it; shell-layout edit mode suppresses the
  fallback so the global element stays editable. Contents: File /
  Edit / View / panel-menu dropdowns, focused-target chip + actions,
  then the panel's actions — the same `ToolbarRow` renderer, styled
  by `--panel-toolbar-*` theme vars.

### 2. Focused target layer

`packages/client/src/lib/toolbar-focus.ts`:

```ts
export interface ToolbarFocus {
  /** Dockview panel id the target belongs to. */
  panelId: string;
  /** Stable identity of the focused thing, e.g. `file:packages/client/src/App.tsx`. */
  key: string;
  /** Target kind, aligned with context-target types (`file`, `db-cell`, …). */
  type: string;
  /** Human label shown as the toolbar's target chip. */
  label: string;
  actions: ToolbarAction[];
}

export function useToolbarFocus(focus: ToolbarFocus | null): void;
```

- One focused target exists at a time; the most recent registration wins.
  Registrations are keyed by hook instance and cleaned up on unmount or
  when the hook receives `null` (selection cleared).
- The global toolbar renders, in order: target chip (label), focused
  actions, separator, active panel actions. An action id present in both
  layers renders once, from the focused layer (focused wins).
- Focus belonging to a non-active panel renders nothing (stale focus
  clears itself visually; switching back restores it).
- Signature-based change detection matches `useToolbarContributions`:
  fresh closures swap silently, subscribers re-render on structural
  change only. Typing/selection churn never re-renders the shell beyond
  the toolbar element itself.
- Focused actions also join `flattenToolbarActions` consumers (palette,
  keybinding run-by-id) through the merged contributions.

### 3. Panel obligations

- A panel registers tools with `useToolbarContributions(panelId, …)`:
  `actions` = the global toolbar buttons, `menus` = File/Edit/View/panel
  menus, `context` = right-click, `status` = status bar items.
- Selection/focus inside a panel registers with `useToolbarFocus(…)`
  from the component that owns the selection state.
- In-panel surfaces that stay are content: sidebars (consistent with the
  main sidebar), composers, find bars, pagination footers, canvas
  palettes/inspectors, tab strips that switch content views. Rows of
  action buttons at the top of panel content move to contributions.
- Status readouts that lived in an in-panel bar (URL, word count, save
  state, page number) become `status` contributions.

### 4. Wiring in this change

- Browser: nav row removed; back/forward/reload-stop/home/bookmark/
  new-tab/sidebar are toolbar actions (home added); URL + private/loading
  state is a status item; view-source close is a toolbar action while
  source is open. Find bar stays (transient content UI).
- Document: mode bar removed; mode switch is a checked toolbar submenu,
  sidebar toggle / PDF-tools toggle / export are actions, path + counts
  + save state are status items.
- PDF viewer: page bar removed; page navigation/zoom/search/tools are
  toolbar actions, page readout is a status item.
- Focused targets wired: selected file (Files), selected grid cell
  (Database), selected diagram node/edge (Diagram), selected git change
  (Source Control). Further panels adopt the same hook as they gain
  selection state.

### 5. Persistence / migration

- No new storage: placement persists in `general.shellLayout`
  (localStorage + Postgres per account); `general.toolbarLabels` is a
  normal setting. Focus state is ephemeral UI state.
- Shell-layout version 3 migration is additive and one-time (above).

### 6. Verification

- `bun run typecheck`, Biome on touched files, `bun run build`.
- Headless screenshots switching panels (Files → Database → Diagram →
  Browser → Document) showing the titlebar toolbar changing per panel
  and per focused target, and panels without in-panel toolbars.
- `.dev/scripts/toolbar-focus-smoke.ts` covers focus merge/dedupe/stale-panel
  rules at the registry level where importable without DOM.
