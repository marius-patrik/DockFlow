# Document requirements — SmartArt (Insert > Illustrations) <!-- req:document-smartart-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-smartart-0002 -->
parity state and open clauses live in [document.md](document.md)
(§3 SmartArt). No profile special cases.

## Contract <!-- req:document-smartart-0003 -->

- Pure engine `packages/client/src/lib/document/smartart.ts`, shared by the editor bar, <!-- req:document-smartart-0004 -->
  the node view and server `document.insert.smartArt*` (auto-MCP, so
  agents build/edit graphics through the identical model).
- Layout catalogue as data: 8 Word categories (list, process, cycle, <!-- req:document-smartart-0005 -->
  hierarchy, relationship, matrix, pyramid, picture), 3 layouts each.
  Layout geometry is computed from the item tree — changing layout,
  colours or style keeps every item's text/level/icon.
- Model `DocumentSmartArt`: `layoutId`, `items` (ordered <!-- req:document-smartart-0006 -->
  `{id, text, level 0-2, iconId}` — the text-pane outline; level is
  promote/demote), `widthCm`, `heightCm`, `colourSchemeId`, `styleId`,
  `altText`. Normalisation repairs junk (unknown layout/scheme/style
  fall back, levels clamp, first item level 0, item count/text caps).
- Operations are pure: add/remove/move/promote/demote item, set text, <!-- req:document-smartart-0007 -->
  change layout, apply colour scheme/style, reset graphic (sample
  items + default scheme/style for the layout), convert to text
  (indented outline), convert to shapes (`DocumentShape[]` at the
  computed node geometry).
- Rendering: deterministic SVG (`smartArtSvg`) — node boxes/polygons, <!-- req:document-smartart-0008 -->
  connectors/arrows, wrapped centred text, picture layouts draw the
  item icon from the shapes icon catalogue. Colour schemes are
  palettes (colourful per-item, monochromatic shades, etc.); styles
  are simple/polished (gradient + shadow)/intense/outline.
- Editor: block atom node `documentSmartArt` carrying the model in <!-- req:document-smartart-0009 -->
  `data-document-smartart` JSON; transient SmartArt bar (insert-bar
  pattern, no in-panel toolbar) with category gallery, text pane
  (per-item text + add/remove/move/promote/demote), layout, colour
  scheme, style, size, reset, convert to text/shapes, alt text.
  EN/CS/SK strings.
- Typst: `// dockflow-smartart: {json}` marker carries the full model <!-- req:document-smartart-0010 -->
  for round-trip; the `#box` fallback lists the outline in PDF.
- No new dependencies, no profile special cases. <!-- req:document-smartart-0011 -->
