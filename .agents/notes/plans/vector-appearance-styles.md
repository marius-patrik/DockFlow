# Vector slice 20 — Appearance panel & Graphic Styles (§7 completion)

Status: built 2026-12-27 (parity 334 → 347/714, 13 boxes flipped;
knockout interplay and the eyedropper tool stay annotated open). Parity: `.agents/notes/requirements/illustrator.md` §7
(15 open boxes at slice start; add fill/stroke, delete/clear/basic,
per-row paint/opacity/blend, eye toggles, style apply/Alt-add and
thumbnails already landed in slice 2).

## Contract

### Model (`packages/client/src/lib/illustrator/model.ts`)

- `AppearanceItem.brushId?: string` — declaration restored (brush
  expansion already reads it; the field comment existed without it).
- `Appearance.stackOrder?: string[]` — unified panel stacking order,
  top-first, holding appearance-item ids and live-effect ids
  interleaved. Absent = derived order (items top-first, then effects),
  so existing documents render identically. Normalisation repairs
  junk: unknown/duplicate ids dropped, missing rows appended in
  derived order. Items/effects arrays keep their own order in sync
  with `stackOrder` (relative order), so renderers that read only
  `items`/`effects` honour panel reordering.
- `Appearance.graphicStyleId?: string` — live link to the graphic
  style that produced this appearance (replace-apply). Editing the
  appearance keeps the link (Illustrator keeps the style name with an
  override marker); Break Link clears it; Redefine Style pushes the
  current appearance into the style and re-applies it to every other
  linked node.
- `GraphicStyle` gains `library?: string` (library set name) and
  `applyScope?: 'replace' | 'add'` (style options: default apply
  behaviour; Alt-click still inverts it).
- `VectorDocument.defaultAppearance?: Appearance` — default appearance
  for new art (preference). Absent = stock basic (blue fill, dark
  stroke). Set from selection / reset to basic from the Appearance
  panel; new-art creation paths (panel `currentAppearance`, server
  drawing/shapes `appearanceFor`) read it. The D key / Default button
  apply basic black-fill/no-stroke… stock `defaultAppearance()` —
  unchanged.

### Engine (`packages/client/src/lib/illustrator/appearance-stack.ts`, pure)

- `appearanceRows(appearance)` → unified rows top-first:
  `{ type: 'opacity' | 'item' | 'effect', id, label, visible }`;
  opacity row pinned at the bottom (Illustrator order), items and
  effects interleaved per `stackOrder`.
- `reorderAppearanceRow(appearance, rowId, toIndex)` — drag reorder;
  rewrites `stackOrder` and the relative order of `items`/`effects`.
- `duplicateAppearanceRow`, `removeAppearanceRow`,
  `moveAppearanceRow(appearance, rowId, delta)` — item and effect
  rows alike; opacity row is not duplicable/removable.
- `copyAppearanceRowToNode(doc, sourceNodeId, rowId, targetNodeId)` —
  Alt-drag copy semantics across objects; `copyAppearanceToNode`
  copies the whole appearance (Eyedropper appearance pick, §8 entry
  point; the eyedropper tool itself stays §8).
- Targets: `appearanceTarget(doc, nodeId, kind)` with
  `kind: 'object' | 'group' | 'layer'` → `{ kind, id, label,
  appearance }` (group = selected group or nearest ancestor group of
  the selected node; layer = the node's layer or the active layer),
  and `setAppearanceTarget(doc, target, appearance)` writing back to
  the node / group node / `LayerDef.appearance`.
- Graphic styles: `createGraphicStyle(doc, nodeId, name?)`,
  `redefineGraphicStyle(doc, styleId, nodeId)` (propagates to linked
  nodes), `duplicateGraphicStyle`, `deleteGraphicStyle` (linked
  nodes keep appearance, link cleared), `renameGraphicStyle`,
  `setGraphicStyleOptions` (name + apply scope),
  `breakGraphicStyleLink(doc, nodeId)`,
  `applyGraphicStyleToNodes(doc, styleId, nodeIds, mode?)` (mode
  defaults to the style's apply scope; replace sets the link).
- Libraries: `GRAPHIC_STYLE_LIBRARIES` built-in sets as data
  (Basic, Buttons, Text effects — each a named set of styles),
  `exportGraphicStyleLibrary(doc, name?)` → JSON string
  (`dockflow-graphic-styles` v1), `importGraphicStyleLibrary(doc,
  json)` → merged doc with fresh ids, junk refused plainly.
  Persistent libraries = the document's style list + export/import;
  built-in sets open into the document on demand.
- `setDefaultAppearance(doc, appearance | null)` and
  `documentDefaultAppearance(doc)`.
- `filterGraphicStyles(styles, query)` for panel search.

### Evaluation (`packages/client/src/lib/illustrator/evaluate.ts`)

- Group appearance applies to contained artwork: group fill/stroke
  items paint over the union of contained subpaths (above children,
  in stack order), group opacity/blend already multiply; knockout
  groups: group items still paint above, contained knockout
  interplay stays §16.
- Layer appearance likewise: layer items paint over that layer's
  artwork; layer opacity already multiplies.
- Effect stack order is evaluation order (already true); reordering
  rows changes it, and SVG/print export share `evaluateDocument`, so
  render/export/print agree.

### Server (`packages/server/src/illustrator-appearance.ts`, auto-MCP)

`appearanceRows`, `appearanceRowOp` (reorder/move/duplicate/remove),
`appearanceCopy` (row or whole, node → node), `appearanceTarget`
(read + write), `graphicStyleOp` (create/redefine/duplicate/delete/
rename/options/break-link/apply), `graphicStyleLibrary`
(list-builtin/open-builtin/export/import), `defaultAppearance`
(get/set-from-node/reset). All protected, zod-bounded, document in /
document out like sibling illustrator procedures.

### Panel (`AppearancePanel.tsx`, `IllustratorPanel.tsx`)

- Appearance stack: target selector (Object / Group / Layer) with
  target label; unified row list in stacking order (items, effects,
  opacity at bottom); HTML5 drag reorder (Alt-drag duplicates at the
  drop point); keyboard navigation (rows focusable, ↑/↓ move focus,
  Alt+↑/↓ reorder, Delete removes, Enter expands) with aria labels;
  effect row click re-edits in the Effects tab; stroke row expands
  to weight/cap/join/miter/dash/align/arrowheads + width-profile and
  brush pickers; default-appearance set/reset controls; linked style
  name + Break Link when present.
- Graphic Styles: search filter, thumbnail size option
  (small/large/list), built-in library sets (open into document),
  export/import library JSON, per-style rename/options (name + apply
  scope)/redefine-from-selection/duplicate/delete, Alt-click inverts
  the style's apply scope.

No new dependencies. No profile special cases.
