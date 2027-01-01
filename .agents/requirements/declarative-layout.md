# Declarative layout JSON — plan & contract <!-- req:declarative-layout-0001 -->

Preserved contract detail (former plan: declarative-layout.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:declarative-layout-0002 -->

Status: schema + parser + diagnostics + v8 seed and the whole-shell tree are in `packages/client/src/lib/declarative-layout/` (sidebar/secondary splits, pinned placements, inset/full bars, floating omnibar/dock, overlay layer, placement settings as recorded migration seeds, hidden surfaces detached losslessly). The renderer (`components/declarative-layout/LayoutNodeView.tsx`: containers/splits/elements/window-area, when-clauses, `$setting:`/`$context:` bindings, unknown-element placeholder in edit mode) and edit mode on the tree (`edit-layout-document.ts` add/move/remove/restore/props, catalogue with every panel as `panel:<id>`, editor section in the layout panel persisting `general.declarativeLayout` per account) are built and unit-tested; profiles-as-trees is wired lib-level: `layoutDocumentFromProfileLayer` resolves any profile layout layer (explicit `root`, stored `general.declarativeLayout` tree, or settings + v8 regions derived to the whole-shell tree), `patchLayoutDocument`/`stackProfileLayoutLayers` give extends stacking with patch-by-id, `profileSettingsFromLayoutDocument` persists a tree through the settings record, and `general.declarativeLayout` is theme-managed so profile switches capture/restore it per profile. Builtin `layout.yaml` files ship explicit `root` trees, and the shell renders from the resolved tree (`components/declarative-layout/DeclarativeShell.tsx` + `resolve-declarative-shell.ts`, migration slice 3): `general.declarativeShellRenderer` is `auto` (stored tree while its surface plan matches live placement settings, derived tree when they diverge), `tree` (stored tree wins; layout-editor edits select it) or `legacy` (pre-tree arrangement), with total fallback to the derived whole-shell tree for absent/malformed/window-less trees. Remaining: panels as elements outside the window area (slice 5, labelled placeholders today), breakpoint variants, and placement settings retiring into tree seeds once `tree` is the only mode. The maintainer: "the layout should also be a json <!-- req:declarative-layout-0003 -->
file allowing its composition to be fully declarable with the app just
having the elements its made from."

Companion to the VS Code-format-extended direction (themes / icon themes / <!-- req:declarative-layout-0004 -->
settings / profiles are VS Code formats + Dockflow extensions). Layout has
no VS Code equivalent, so `layout.json` is a Dockflow format in the same
spirit: plain JSON, settings keys inside it stay VS Code-style dotted keys.

## Principle <!-- req:declarative-layout-0005 -->

The app ships **elements** (a registry of components with declared props) <!-- req:declarative-layout-0006 -->
and a **renderer**. Everything about composition — what exists, where,
nested in what, sized how, visible when — is data in `layout.json`.
No shell structure is hardcoded in components: if a profile look needs a
different arrangement, it is a different tree, never a code branch
(no-profile-special-cases rule, enforced by the existing grep gate).

Today only three regions are declarative (`general.shellLayout` v8: <!-- req:declarative-layout-0007 -->
titlebar / statusbar / sidebar element lists, `packages/client/src/lib/shell-layout.ts`).
The rest of the composition is hardcoded or encoded indirectly in
placement settings: sidebar side/width/collapsed, pinned placement
(sidebar list vs activity bar vs floating dock vs edge dock), secondary
panel/sidebar areas, main Dockview area, floating layer, titlebar/
statusbar inset-vs-full, omnibar location, account menu pinned to the
sidebar foot. This plan makes all of it one tree.

## The three layers (structure vs state vs settings) <!-- req:declarative-layout-0008 -->

Keeping these separate is the whole design: <!-- req:declarative-layout-0009 -->

1. **Structure** — `layout.json`: the tree. Shipped by profiles, editable <!-- req:declarative-layout-0010 -->
   by the user (edit mode / JSON), diffed against the profile base like
   every other theme layer (defaults -> stack -> user diff).
2. **State** — runtime geometry/session: open panels/tabs, split sizes the <!-- req:declarative-layout-0011 -->
   user dragged, collapsed rails, floating rects, active panel. Persisted
   per account as today (layout blob + localStorage); never written back
   into `layout.json`. The tree declares *defaults and constraints*
   (default size, min/max, collapsible); state records *current values*.
3. **Settings** — behaviour/appearance values (`appearance.density`, <!-- req:declarative-layout-0012 -->
   `editor.fontSize`, …) stay in settings layers. Elements bind to them;
   the tree does not duplicate them. Placement settings that only encode
   structure (`appearance.sidebarPosition`, `general.pinnedPlacement`,
   `general.omnibarLocation`, `appearance.titlebarPlacement`, …) become
   legacy seeds: read once during migration, then derived from / replaced
   by the tree and deprecated.

## Schema (contract) <!-- req:declarative-layout-0013 -->

<!-- req:declarative-layout-0014 -->

```jsonc
{
  "kind": "layout",
  "version": 1,
  "label": "VS Code layout",
  "root": { /* LayoutNode tree */ },
  "settings": { /* non-structural settings this layer sets, as today */ }
}
```

<!-- req:declarative-layout-0015 -->

```ts
type LayoutNode =
  | ElementNode      // leaf: one registered element
  | ContainerNode    // row | column | stack | grid | overlay
  | SplitNode        // resizable panes (sidebar/main, secondary areas)
  | WindowAreaNode;  // the Dockview tiling/floating surface

interface ElementNode {
  element: string;              // registry id, e.g. "omnibar", "panel:files"
  id?: string;                  // stable instance id (default: element@path)
  props?: Record<string, Json>; // validated against the registry prop schema
  size?: SizeSpec;
  when?: string;                // when-clause over context keys
  style?: ElementStyle;         // bg/padding/radius/opacity (as v8)
}

interface ContainerNode {
  container: 'row' | 'column' | 'stack' | 'grid' | 'overlay';
  id?: string;
  children: LayoutNode[];
  gap?: SizeToken;              // default: --shell-spacing (one owner rule)
  align?: 'start' | 'center' | 'end' | 'stretch';
  size?: SizeSpec;
  when?: string;
  variants?: BreakpointVariant[]; // alternate subtree/props under a width
}

interface SplitNode {
  split: 'horizontal' | 'vertical';
  id: string;                   // state key for dragged sizes
  panes: { node: LayoutNode; size: SizeSpec; collapsible?: CollapseSpec }[];
}

interface SizeSpec {
  basis?: string;               // 'auto' | '256px' | '38%' | token name
  grow?: number; shrink?: number;
  min?: string; max?: string;
}
```

Rules: <!-- req:declarative-layout-0016 -->

- **Data only.** Props are JSON values validated against the element's <!-- req:declarative-layout-0017 -->
  prop schema. No functions, no expressions beyond two binding forms:
  `"$setting:appearance.density"` and `"$context:activePanel"` — resolved
  by the renderer, re-render on change. Anything richer is a new element
  or a new prop, i.e. a general capability.
- **`when` clauses** reuse the keybinding when-clause language/context <!-- req:declarative-layout-0018 -->
  keys (`packages/client/src/lib/keybindings.ts`): `"sidebarVisible"`,
  `"activePanel == 'editor'"`, `"width < 900"`. One language everywhere.
- **Breakpoint variants** replace today's imperative narrow-width <!-- req:declarative-layout-0019 -->
  collapsing (right sidebar -> icon rail, status bar shedding items):
  a container declares `{ "maxWidth": 900, "props": {…} }` or an alternate
  `children` list. The renderer picks by measured width.
- **Unknown elements/props never crash**: unknown element renders a <!-- req:declarative-layout-0020 -->
  labelled placeholder in edit mode and nothing in normal mode, and is
  reported in the layout diagnostics (same honesty rule as imports).
  Unknown props are preserved on round-trip (forward compatibility,
  like VS Code theme files).
- **Stable ids**: instance ids are React keys and state keys; missing ids <!-- req:declarative-layout-0021 -->
  derive deterministically from tree path (v8 lesson: regenerated ids
  remount the shell).
- **Versioned + migrated**: `version` with a pure migration chain <!-- req:declarative-layout-0022 -->
  (junk-tolerant parse at the boundary, caps on depth/node count).

## Element registry (the app's side of the contract) <!-- req:declarative-layout-0023 -->

One registry is the single source for renderer, edit mode, validation, <!-- req:declarative-layout-0024 -->
docs and MCP. Extends today's `SHELL_ELEMENTS` (`packages/client/src/lib/shell-layout.ts`):

<!-- req:declarative-layout-0025 -->

```ts
interface ElementDef {
  id: string;                    // 'omnibar', 'pinned-list', 'panel:files'
  label: string; description: string;
  category: 'chrome' | 'navigation' | 'status' | 'panel' | 'content' | 'primitive';
  props: PropSchema;             // JSON-schema subset: type/enum/default/range
  singleton?: boolean;           // default true; spacer/separator/label multi
  placement?: {                  // constraints the editor enforces
    parents?: ContainerKind[];   // e.g. file-tree only in a column
    orientation?: 'horizontal' | 'vertical' | 'any';
  };
  defaultSize?: SizeSpec;
  settingsKeys?: string[];       // Configure… surface (as today)
  component: LazyComponent;      // code side; never serialised
}
```

- **Everything is an element**: today's 33 shell elements, plus <!-- req:declarative-layout-0026 -->
  `window-area` (Dockview grid + floating layer), `pinned-list` in all
  its placements (activity bar / dock / sidebar list become container +
  props, not `general.pinnedPlacement` modes), `sidebar-section`,
  `account-menu`, `welcome` (empty-workspace surface), `notifications`,
  `dialog-host`, `coach-marks`, and every panel as `panel:<id>` so a
  profile can declare e.g. a fixed terminal strip or a chat column
  outside the tab area. Panel internals (their own sidebars/inspectors)
  join in a later phase under the same schema.
- **Primitives**: `spacer`, `separator`, `label`, `icon-button` <!-- req:declarative-layout-0027 -->
  (command-bound: `{ "command": "workbench.action.…" }`), `group`
  (titled collapsible section). Command-bound primitives make menus/
  toolbars declarable too, converging with the context-menu config.
- **Catalogue is generated** from the registry (like the theme-var usage <!-- req:declarative-layout-0028 -->
  index): edit-mode palette, JSON schema file for editors
  (`layout.schema.json`, `$schema` in every layout file), docs page,
  and an MCP tool (`layout.elements`) so agents compose layouts through
  the same contract (entire-app-as-MCP rule).
- **Registration is the extension point**: a new feature ships an element <!-- req:declarative-layout-0029 -->
  def + component; it is immediately placeable in any profile/user layout
  with zero shell changes. No element may read the active profile id.

## Renderer <!-- req:declarative-layout-0030 -->

- Recursive `LayoutNodeView`: containers -> flex/grid/overlay divs with <!-- req:declarative-layout-0031 -->
  the spacing-token ownership rules (one owner per junction — the tree
  makes ownership explicit: gap belongs to the container, padding to the
  element, never both); splits -> resizable panes writing sizes to
  state; `window-area` -> the existing Dockview wiring unchanged inside.
- Subscriptions are per-binding (perf rule): a `$setting:`/`when` change <!-- req:declarative-layout-0032 -->
  re-renders only the bound node, never the shell.
- Edit mode operates on the tree: drag elements between containers, <!-- req:declarative-layout-0033 -->
  inspector generated from the prop schema, add/remove from the
  catalogue, JSON view of the user diff. Every edit writes the diff
  layer, not the profile file.
- Fallback: an invalid/absent tree renders the built-in Dockflow tree <!-- req:declarative-layout-0034 -->
  (itself just the dockflow profile's `layout.json`, bundled) — the app
  can never compose itself into a blank screen; a "reset layout"
  command always exists in the palette/menubar regardless of tree.

## Profiles as layout JSON <!-- req:declarative-layout-0035 -->

- Each `profiles/<id>/layout.json` becomes `{ kind, version, root, <!-- req:declarative-layout-0036 -->
  settings }`: the full explicit tree for that look (VS Code: activity
  bar column + sidebar split + titlebar row + statusbar row; macOS:
  dock overlay + no statusbar node at all — absence, not hidden-region
  flag; ChatGPT: rail + sidebar + centred window-area; XP: taskbar row
  with start element). `hiddenRegions` disappears: a region that should
  not render is simply not in the tree (edit mode can re-add it from the
  catalogue).
- Stacking/inheritance unchanged (ADR-0024): `extends` stacks parents <!-- req:declarative-layout-0037 -->
  first; a child layer may replace the whole `root` or patch subtrees by
  node id (`"patch": { "sidebar": {…} }`) — patch-by-id is what makes
  variants (e.g. VS Code with right sidebar) one small file.
- User tweaks are the diff vs the resolved stack base, same as colour/ <!-- req:declarative-layout-0038 -->
  settings layers today; switching profiles captures/restores per
  profile with no leakage.
- Import/export: layout JSON joins the profile zip; a standalone <!-- req:declarative-layout-0039 -->
  `layout.json` can be imported/applied like a theme file.

## Migration (no big bang, screenshot-gated) <!-- req:declarative-layout-0040 -->

1. **Schema + registry + renderer behind the current shell**: tree <!-- req:declarative-layout-0041 -->
   renderer renders titlebar/statusbar/sidebar from a tree generated
   from the v8 config (`general.shellLayout` regions -> three container
   nodes). Behaviour identical; v8 parse/migrations stay as the seed.
2. **Whole-shell tree**: sidebar split, pinned placements, secondary <!-- req:declarative-layout-0042 -->
   areas, window-area, overlays become nodes; placement settings become
   migration seeds (read once, generate tree, mark deprecated). Default
   tree = today's `defaultShellLayout` + hardcoded structure, expressed
   as data; geometry probe + screenshots prove pixel parity.
3. **Profiles converted**: each built-in profile gets its explicit tree; <!-- req:declarative-layout-0043 -->
   `general.shellLayout` leaves `THEME_MANAGED_KEYS` (the tree is the
   layer); profile-identity grep stays zero; exact-match screenshots
   (VS Code/macos/windows/XP) compared before/after.
4. **Edit mode on the tree** + catalogue palette + JSON diff view; <!-- req:declarative-layout-0044 -->
   breakpoint variants replace imperative collapsing.
5. **Panels as elements** (`panel:<id>` placeable outside window-area), <!-- req:declarative-layout-0045 -->
   then panel-internal composition as phase 2 of the same schema.

Each slice: unit tests for parse/migrate/diff (pure lib), headless <!-- req:declarative-layout-0046 -->
screenshot + geometry probe vs the pre-slice shell, verify gates.
User layouts saved under v8 migrate losslessly (regions, instances,
styles, hidden regions -> omitted nodes with the elements preserved in
a `detached` list so unhiding/editing can restore them).

## Decisions for the maintainer <!-- req:declarative-layout-0047 -->

- D1: user structural edits stored as diff vs profile base (recommended, <!-- req:declarative-layout-0048 -->
  consistent with all layers) vs full tree copy per user.
- D2: patch-by-id subtree overrides in child profile layers <!-- req:declarative-layout-0049 -->
  (recommended) vs whole-tree replacement only.
- D3: panels placeable outside the window area in phase 1 of panel <!-- req:declarative-layout-0050 -->
  elements, or shell-only until panel internals join.
- D4: breakpoint variants in the tree (recommended) vs keeping <!-- req:declarative-layout-0051 -->
  responsive behaviour in components.
