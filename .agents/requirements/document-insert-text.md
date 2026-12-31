# Document requirements — Insert > Text <!-- req:document-insert-text-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-insert-text-0002 -->
parity state and open clauses live in [document.md](document.md)
(§3 Text). No profile special cases.

No new dependencies, no profile special cases. <!-- req:document-insert-text-0003 -->

## Scope <!-- req:document-insert-text-0004 -->

Text box gallery + draw, text box formatting, linked text boxes, <!-- req:document-insert-text-0005 -->
Quick Parts (AutoText / document property / field), Building Blocks
Organizer, save selection to Quick Parts, WordArt gallery + text
effects, drop cap, signature line, date & time, object insert
(create new / from file, display as icon, link to file), embedded
object edit/convert/packager, horizontal line + quick inserts.

## Model — `packages/client/src/lib/document/insert-text.ts` (pure engine) <!-- req:document-insert-text-0006 -->

One atom block node `documentTextBox` carries a normalised <!-- req:document-insert-text-0007 -->
`DocumentTextObject`; `kind` selects the Word surface:

<!-- req:document-insert-text-0008 -->

```ts
type TextObjectKind = 'textbox' | 'wordart' | 'signature' | 'object';
interface DocumentTextObject {
  id: string;                 // stable id (link chain identity)
  kind: TextObjectKind;
  text: string;               // box / WordArt / signature caption text
  widthCm: number; heightCm: number;
  fillKind: 'none' | 'solid' | 'gradient';
  fill: string; gradientTo: string;
  outline: string; outlineWidthPt: number;
  outlineDash: 'solid' | 'dashed' | 'dotted' | 'double';
  effect: 'none' | 'shadow' | 'glow' | 'soft-edge' | 'reflection' | 'bevel';
  columns: number;            // 1–4 text columns
  columnGapCm: number;
  marginTopCm: number; marginRightCm: number;
  marginBottomCm: number; marginLeftCm: number;
  autofit: 'none' | 'shape' | 'text';
  wrap: 'inline' | 'square' | 'tight' | 'through'
      | 'top-bottom' | 'behind' | 'in-front';
  verticalAlign: 'top' | 'middle' | 'bottom';
  rotation: number;
  fontFamily: string; fontSizePt: number; bold: boolean; italic: boolean;
  textAlign: 'left' | 'center' | 'right' | 'justify';
  textColour: string;
  // Linked text boxes: next/previous box id in the chain.
  nextId: string | null; previousId: string | null;
  // WordArt
  wordArtStyle: string;       // gallery preset id
  transform: 'none' | 'arch-up' | 'arch-down' | 'wave' | 'chevron'
           | 'circle' | 'triangle' | 'slant-up' | 'slant-down' | 'fade';
  letterSpacingPt: number;
  // Signature line
  signerName: string; signerTitle: string; signerEmail: string;
  instructions: string; showDate: boolean; allowComments: boolean;
  signedName: string; signedAt: string | null;
  // Embedded object
  objectType: string;         // e.g. spreadsheet, chart, document, package
  fileName: string;           // from-file name ('' = create new)
  displayAsIcon: boolean; linkToFile: boolean;
  content: string;            // embedded payload text (edit in place)
}
```

- `normalizeTextObject(value)` — junk repair: unknown enums fall <!-- req:document-insert-text-0009 -->
  back, geometry/columns/margins clamp, hex colours validated,
  text capped, ids slugified.
- Galleries as data: `TEXT_BOX_GALLERY`, `WORDART_GALLERY` <!-- req:document-insert-text-0010 -->
  (style presets), `WORDART_TRANSFORMS`, `OBJECT_TYPES`,
  `applyTextBoxGallery` / `applyWordArtStyle`.
- `textObjectSvg(object)` — deterministic SVG for editor node view, <!-- req:document-insert-text-0011 -->
  gallery thumbnails and server rendering (WordArt transforms use
  text paths / skew; signature draws the rule + X + signer block;
  object draws icon or embedded content preview).
- `textObjectBoxStyle(object)` — cm size + wrap float behaviour. <!-- req:document-insert-text-0012 -->
- Linked boxes: `linkTextBoxes(objects, fromId, toId)`, <!-- req:document-insert-text-0013 -->
  `breakTextBoxLink(objects, id)`, `textBoxChain(objects, id)`
  (ordered, cycle-safe), `flowLinkedText(objects)` — estimates
  per-box capacity from size/columns/font and distributes the head
  box text across the chain, reporting overflow.
- Quick Parts / Building Blocks: `BUILDING_BLOCK_CATEGORIES` <!-- req:document-insert-text-0014 -->
  (autotext, document-property, field, header, footer, cover,
  table, text-box), built-in `BUILDING_BLOCKS`, user entries with
  `normalizeBuildingBlock`, `searchBuildingBlocks(blocks, query,
  category)`, organizer ops `upsertBuildingBlock` /
  `deleteBuildingBlock`, `resolveBuildingBlock(block, context)`
  (document properties + fields resolve against title/author/date/
  page context; AutoText inserts its text).
- `DOCUMENT_PROPERTIES`, `FIELD_TYPES` catalogues as data. <!-- req:document-insert-text-0015 -->
- Date & time: `DATE_TIME_FORMATS` (format ids with Intl options), <!-- req:document-insert-text-0016 -->
  `formatDateTime(date, formatId, locale)` — language follows the
  app locale; update-automatically inserts a field token the
  resolver refreshes.
- Drop cap: `DropCap { mode: 'dropped' | 'in-margin' | null, <!-- req:document-insert-text-0017 -->
  lines, distanceCm, fontFamily }` stored as paragraph attrs
  (`dropCapMode/Lines/DistanceCm/Font`) in the paragraph format
  model; `normalizeDropCap`, CSS variables via
  `paragraphFormatStyle`, Typst marker round-trip.
- Horizontal line: `HORIZONTAL_LINE_STYLES` + `horizontalLineObject` <!-- req:document-insert-text-0018 -->
  (a thin filled text object with width/colour/alignment), beside
  the existing `horizontalRule` quick insert.

## Editor <!-- req:document-insert-text-0019 -->

- `documentTextBox` atom node (shape/SmartArt pattern): node view <!-- req:document-insert-text-0020 -->
  renders engine SVG, `data-document-text-object` JSON in HTML.
- Transient `DocumentTextBar` (insert-bar pattern, no in-panel <!-- req:document-insert-text-0021 -->
  toolbar) opened from Insert > Text box / Quick Parts / WordArt /
  Drop cap / Signature line / Date & Time / Object / Horizontal
  line, with tabs per surface. With a text object selected the bar
  edits its formatting (fill/outline/effects/columns/margins/
  autofit/wrap, link create/break + next/previous jump, WordArt
  style/transform, signature sign, object content edit/convert).
- Draw text box: gallery insert plus a draw mode — drag on the page <!-- req:document-insert-text-0022 -->
  surface sizes the box, release inserts it (click inserts default).
- User building blocks persist in localStorage <!-- req:document-insert-text-0023 -->
  (`dockflow-document-building-blocks`), organizer lists built-in +
  user entries with insert/edit/delete/category filter; save
  selection stores the current selection as a Quick Part.
- Drop cap applies to the current paragraph; date/time inserts <!-- req:document-insert-text-0024 -->
  formatted text or an updating field token; Quick Parts insert
  resolved text at the cursor.
- EN/CS/SK strings, i18n parity gate. <!-- req:document-insert-text-0025 -->

## Server (auto-MCP) <!-- req:document-insert-text-0026 -->

`document.insert.textCatalogue` (galleries, categories, properties, <!-- req:document-insert-text-0027 -->
fields, formats, object types), `document.insert.textObject`
(normalise + SVG + flow), `document.insert.buildingBlocks`
(search/resolve/organizer ops), `document.insert.dateTime`
(format in a locale). Protected, zod-bounded — agents get the
identical engine.

## Typst round-trip <!-- req:document-insert-text-0028 -->

`// dockflow-text-object: {json}` marker + `#box` fallback (text / <!-- req:document-insert-text-0029 -->
signature block / object label) in PDF; parser restores the node.
Drop cap rides the paragraph-format marker
(`drop-cap=mode:lines:distance:font`).

## Honest partials <!-- req:document-insert-text-0030 -->

- Embedded objects store text payloads (spreadsheet/chart/document <!-- req:document-insert-text-0031 -->
  content edited in place as text; convert changes the object
  type); native OLE binary objects are not executed — packager
  objects carry file name + payload.
- Signature line signing is typed-name + date (no certificate <!-- req:document-insert-text-0032 -->
  cryptography — that is a dependency/identity decision).
- Linked-box flow uses a deterministic capacity estimate, not <!-- req:document-insert-text-0033 -->
  full text layout; overflow is reported, never dropped.
- WordArt transforms are SVG text-path/skew renderings; PDF <!-- req:document-insert-text-0034 -->
  fallback is the boxed text.
