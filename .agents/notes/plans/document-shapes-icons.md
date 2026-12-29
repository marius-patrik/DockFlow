# Document Insert > Illustrations > Shapes & Icons (Word parity §3)

Status: implemented 2026-12-27. Contract for the Shapes and Icons
rows of `.agents/notes/requirements/document.md` §3. No new dependencies: shapes
render as inline SVG from a pure engine; icons are a built-in
stroke-icon catalogue defined as SVG path data (no icon service).

## Engine — `packages/client/src/lib/document/shapes.ts` (pure, no tiptap imports)

Shared by the editor Shapes bar, the shape node view and the server
`document.insert.*` procedures (auto-MCP), same pattern as
`picture-format.ts`.

- `SHAPE_CATEGORIES` — Word's gallery groups: `lines`, `rectangles`,
  `basic`, `block-arrows`, `equation`, `flowchart`, `stars-banners`,
  `callouts`. `SHAPE_CATALOGUE` carries at least two shapes per
  category (line, arrow, double arrow, elbow, curve; rectangle,
  rounded rectangle, snip, frame; oval, triangle, diamond, pentagon,
  hexagon, cross, heart, lightning, sun, moon, cloud; right/left/
  up/down/left-right arrows, chevron; plus, minus, multiply, divide,
  equal, not-equal; process, decision, terminator, document, data;
  star, explosion, ribbon, scroll; rectangular/rounded/oval/cloud
  callouts), each with a unit-box SVG path or primitive.
- `DocumentShape` model: `{ kind: 'shape' | 'icon', shapeId, text,
  widthCm, heightCm, rotation, flipH, flipV, fill, fillKind
  (solid|none|gradient), gradientTo, outline, outlineWidthPt,
  outlineDash (solid|dash|dot|dash-dot), arrowStart, arrowEnd,
  effect (none|shadow|glow|soft-edge|reflection|bevel), styleId,
  textDirection (horizontal|vertical), textAlign, autofit,
  marginCm, altText }`.
- `normalizeDocumentShape(input)` — junk-repair trust boundary:
  unknown shape ids fall back, dimensions/rotation/margins clamp,
  colours validate as hex, text/alt text cap.
- `shapeSvg(shape)` — deterministic SVG markup (viewBox 0 0 100 100,
  `preserveAspectRatio="none"` for shapes so width/height are real
  geometry; icons keep aspect) with fill/gradient/outline/dash/
  arrowheads/effect filter and centred wrapped text (vertical text
  rotates). All text is XML-escaped.
- `SHAPE_STYLES` — style gallery presets (fill/outline/effect
  bundles); `applyShapeStyle(shape, styleId)`.
- `changeShape(shape, shapeId)` — change shape keeping text/format.
- `ICON_CATALOGUE` — built-in icons (check, star, heart, home,
  mail, phone, calendar, clock, search, settings, user, users,
  file, folder, download, upload, lock, bell, map-pin, camera,
  music, video, book, briefcase, globe, zap, shield, thumbs-up,
  message, info, warning) as 24×24 stroke paths; `searchIcons(q)`
  is diacritics-folded. Recolour = the shape outline colour;
  convert-to-shape = same node with `kind: 'shape'` geometry kept
  as the icon path scaled into the shape box (editable fill/outline
  then apply as for any shape).

## Document model

- Block atom node `documentShape`
  (`packages/client/src/components/document/shape-extension.ts`), one `shape`
  attribute (the normalised model), `data-document-shape` JSON in
  HTML, node view renders `shapeSvg` at width/height cm with
  rotation/flips. Selected shape is edited from the Shapes bar.
- Typst: `// dockflow-shape: {json}` marker line plus a `#box`
  fallback carrying the shape text, so PDF export shows the text in
  a bordered box and the parser restores the full shape node from
  the marker. Icons likewise (`kind: 'icon'` in the JSON).

## Server — `document.insert.*` (protected, zod-bounded, auto-MCP)

- `shapeCatalogue` — categories, shapes, styles, icons.
- `shape` — normalise a shape input and return it with its SVG
  (agents insert shapes with the identical engine the UI runs).
- `icons` — search the icon catalogue.

## UI — `packages/client/src/components/document/DocumentShapesBar.tsx`

Transient bar (picture/insert-bar pattern, no in-panel toolbar),
opened by the Insert > Shapes / Icons actions.

- Category picker + shape gallery (SVG thumbnails), icon search +
  icon gallery; click inserts at the cursor. Lock drawing mode
  toggle keeps the bar open for repeated inserts (Word behaviour);
  otherwise inserting closes the bar.
- With a shape selected: text field, width/height cm, rotation,
  flip H/V, fill kind + colours (react-colorful), outline colour/
  width/dash, arrowheads, effect, style gallery, change-shape
  picker, text direction/alignment/autofit/margin, alt text,
  convert icon to shape, delete.
- EN/CS/SK strings, i18n parity enforced.

## Honest scope

Shape insert is click-to-insert at default size (then resize in the
bar), not drag-to-draw on the page; edit-points and merge-shapes
(boolean) remain open parity rows. Scribble/freeform remains.
SmartArt and Charts are their own later slices.
