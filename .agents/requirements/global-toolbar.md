# global toolbar <!-- req:global-toolbar-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Positive statements only; this file is the contract the code is built against. <!-- req:global-toolbar-0002 -->

## Goal <!-- req:global-toolbar-0003 -->

One global toolbar component serves every tab. Its contents follow the <!-- req:global-toolbar-0004 -->
focused target: the active panel's tools, plus contextual actions for
the thing focused inside that panel (editor selection, grid cell,
diagram node, selected file, …). Panels are content-only while the
global toolbar is visible; when it is not (titlebar hidden, or the
toolbar element not placed in a visible region) every panel renders
its own toolbar from the same registry. The
default Dockflow layout hides the titlebar and puts the sidebar toggle
at the right edge of the status bar, so panel toolbars are its norm.

## Current state found by audit (2026-12-27) <!-- req:global-toolbar-0005 -->

- The toolbar hook registry (`packages/client/src/lib/toolbar.ts`) already collects <!-- req:global-toolbar-0006 -->
  per-panel `menus` / `actions` / `context` / `status` contributions and
  the shell renders the active panel's set.
- The `toolbar-actions` shell element renders `actions` as icon buttons, <!-- req:global-toolbar-0007 -->
  and shell-layout edit mode can place it in any region — but the default
  layout and every built-in profile omit it, so panel actions are
  invisible until the user adds the element by hand.
- Contributions key on the active panel only; there is no focused-target <!-- req:global-toolbar-0008 -->
  layer inside a panel.
- In-panel toolbars that remain: Browser slim nav row, Document mode <!-- req:global-toolbar-0009 -->
  bar, PDF page bar (inside Document). Everything else already registers
  contributions.

## Contract <!-- req:global-toolbar-0010 -->

### 1. The component <!-- req:global-toolbar-0011 -->

- `GlobalToolbar` (`packages/client/src/components/GlobalToolbar.tsx`) is the single <!-- req:global-toolbar-0012 -->
  toolbar surface. The shell-layout element id stays `toolbar-actions`
  (persisted layouts keep working); its label is "Global toolbar".
- Default placement: titlebar, right side (after menubar / header <!-- req:global-toolbar-0013 -->
  omnibar, before location-seeded extras). Movable to statusbar/sidebar
  in shell-layout edit mode like every element; removable there. The
  default layout hides the titlebar region (elements stay placed;
  unhiding restores menubar + global toolbar) unless a location
  setting seeds an element into the header.
- Every built-in profile layout (`.data/resourcepacks/*/profiles/layout.yaml`) places it in <!-- req:global-toolbar-0014 -->
  the titlebar.
- Saved layouts migrate once: shell-layout config version 2 → 3 appends <!-- req:global-toolbar-0015 -->
  `toolbar-actions` to the titlebar when it is placed nowhere; removing
  it afterwards sticks (same pattern as the secondary-sidebar toggle).
- Rendering: icon buttons with `Tip` tooltips (label + shortcut), <!-- req:global-toolbar-0016 -->
  `separatorBefore` dividers, `checked` = pressed/highlight state,
  `submenu` actions open a dropdown, disabled state honoured.
  Overflow: buttons that do not fit collapse into a "More actions"
  dropdown (measured with ResizeObserver, transform-free). In
  shell-layout edit mode an empty toolbar shows a placeholder so the
  element stays findable.
- Settings: `general.toolbarLabels` (`icons` default | `icons-labels`) <!-- req:global-toolbar-0017 -->
  shows text labels next to icons. Live-applied, persisted per account.
- Panel fallback: `PanelToolbar` (same file) renders at the top of <!-- req:global-toolbar-0018 -->
  every panel (wrapper in `packages/client/src/lib/layout/panel-registry.ts`, all panel components
  incl. dynamic editor/document/browser) when
  `isShellElementVisible(layout, 'toolbar-actions')` is false.
  `general.panelToolbar` (`auto` default | `always` | `never`,
  theme-managed) controls it; shell-layout edit mode suppresses the
  fallback so the global element stays editable. Contents: File /
  Edit / View / panel-menu dropdowns, focused-target chip + actions,
  then the panel's actions — the same `ToolbarRow` renderer, styled
  by `--panel-toolbar-*` theme vars.

### 2. Focused target layer <!-- req:global-toolbar-0019 -->

`packages/client/src/lib/toolbar-focus.ts`: <!-- req:global-toolbar-0020 -->

<!-- req:global-toolbar-0021 -->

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

- One focused target exists at a time; the most recent registration wins. <!-- req:global-toolbar-0022 -->
  Registrations are keyed by hook instance and cleaned up on unmount or
  when the hook receives `null` (selection cleared).
- The global toolbar renders, in order: target chip (label), focused <!-- req:global-toolbar-0023 -->
  actions, separator, active panel actions. An action id present in both
  layers renders once, from the focused layer (focused wins).
- Focus belonging to a non-active panel renders nothing (stale focus <!-- req:global-toolbar-0024 -->
  clears itself visually; switching back restores it).
- Signature-based change detection matches `useToolbarContributions`: <!-- req:global-toolbar-0025 -->
  fresh closures swap silently, subscribers re-render on structural
  change only. Typing/selection churn never re-renders the shell beyond
  the toolbar element itself.
- Focused actions also join `flattenToolbarActions` consumers (palette, <!-- req:global-toolbar-0026 -->
  keybinding run-by-id) through the merged contributions.

### 3. Panel obligations <!-- req:global-toolbar-0027 -->

- A panel registers tools with `useToolbarContributions(panelId, …)`: <!-- req:global-toolbar-0028 -->
  `actions` = the global toolbar buttons, `menus` = File/Edit/View/panel
  menus, `context` = right-click, `status` = status bar items.
- Selection/focus inside a panel registers with `useToolbarFocus(…)` <!-- req:global-toolbar-0029 -->
  from the component that owns the selection state.
- In-panel surfaces that stay are content: sidebars (consistent with the <!-- req:global-toolbar-0030 -->
  main sidebar), composers, find bars, pagination footers, canvas
  palettes/inspectors, tab strips that switch content views. Rows of
  action buttons at the top of panel content move to contributions.
- Status readouts that lived in an in-panel bar (URL, word count, save <!-- req:global-toolbar-0031 -->
  state, page number) become `status` contributions.

### 4. Wiring in this change <!-- req:global-toolbar-0032 -->

- Browser: nav row removed; back/forward/reload-stop/home/bookmark/ <!-- req:global-toolbar-0033 -->
  new-tab/sidebar are toolbar actions (home added); URL + private/loading
  state is a status item; view-source close is a toolbar action while
  source is open. Find bar stays (transient content UI).
- Document: mode bar removed; mode switch is a checked toolbar submenu, <!-- req:global-toolbar-0034 -->
  sidebar toggle / PDF-tools toggle / export are actions, path + counts
  + save state are status items. <!-- req:global-toolbar-0035 -->
- PDF viewer: page bar removed; page navigation/zoom/search/tools are <!-- req:global-toolbar-0036 -->
  toolbar actions, page readout is a status item.
- Focused targets wired: selected file (Files), selected grid cell <!-- req:global-toolbar-0037 -->
  (Database), selected diagram node/edge (Diagram), selected git change
  (Source Control). Further panels adopt the same hook as they gain
  selection state.

### 5. Persistence / migration <!-- req:global-toolbar-0038 -->

- No new storage: placement persists in `general.shellLayout` <!-- req:global-toolbar-0039 -->
  (localStorage + Postgres per account); `general.toolbarLabels` is a
  normal setting. Focus state is ephemeral UI state.
- Shell-layout version 3 migration is additive and one-time (above). <!-- req:global-toolbar-0040 -->

### 6. Verification <!-- req:global-toolbar-0041 -->

- `bun run typecheck`, Biome on touched files, `bun run build`. <!-- req:global-toolbar-0042 -->
- Headless screenshots switching panels (Files → Database → Diagram → <!-- req:global-toolbar-0043 -->
  Browser → Document) showing the titlebar toolbar changing per panel
  and per focused target, and panels without in-panel toolbars.
- `.dev/scripts/toolbar-focus-smoke.ts` covers focus merge/dedupe/stale-panel <!-- req:global-toolbar-0044 -->
  rules at the registry level where importable without DOM.
