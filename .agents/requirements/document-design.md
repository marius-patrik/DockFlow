# Document requirements — Design tab (Word §5) <!-- req:document-design-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-design-0002 -->
parity state and open clauses live in [document.md](document.md)
(§5 Design). No profile special cases.

## Model <!-- req:document-design-0003 -->

`PageSetup.design?: DocumentDesign` (types in <!-- req:document-design-0004 -->
`packages/client/src/lib/document-types.ts`, engine `packages/client/src/lib/document/design.ts`) so
the design persists with the existing document state (Postgres +
localStorage mirror) and reaches the server Typst preamble through
the existing page-setup wire shape. Absent design = stock document,
byte-identical preamble.

<!-- req:document-design-0005 -->

```ts
interface DocumentDesign {
  themeId: string;                 // built-in or 'custom'
  themeName: string;
  colours: ThemeColours;           // text, background, accent1..6,
                                   // hyperlink, followedHyperlink
  fonts: { heading: string; body: string };
  effects: 'none'|'subtle'|'moderate'|'intense';
  styleSet: string;                // style-set gallery id
  spacing: string;                 // paragraph-spacing set id
  defaults: { fontFamily: string; fontSizePt: number;
              spaceAfterPt: number; lineSpacing: number };
  watermark: Watermark;            // none | text | picture
  pageBackground: PageBackground;  // none|fill|gradient|texture|pattern|picture
  pageBorder: PageBorder;          // style/colour/width/art/offset/applyTo
  printBackground: boolean;        // background+watermark in export
}
```

All fields junk-repair normalised (`normalizeDocumentDesign`): <!-- req:document-design-0006 -->
colours are `#rrggbb`, numbers clamped, picture data URLs capped and
restricted to `data:image/…`, unknown ids fall back to stock.

## Engine (`packages/client/src/lib/document/design.ts`, pure) <!-- req:document-design-0007 -->

- Catalogues as data: 8 built-in themes (Office, Facet, Integral, <!-- req:document-design-0008 -->
  Ion, Organic, Retrospect, Slice, Vapor Trail — colour/font/effects
  triples), colour sets, font pairs, effects sets, style sets
  (Default, Distinctive, Elegant, Fancy, Manuscript, Newsprint,
  Simple, Word 2003/2010/2013), paragraph-spacing sets (No Paragraph
  Space, Compact, Tight, Open, Relaxed, Double), watermark gallery
  (Confidential, Do Not Copy, Draft, Urgent, ASAP, Sample), page
  border art, background patterns/textures.
- `applyTheme / applyColourSet / applyFontPair / applyEffects / <!-- req:document-design-0009 -->
  applyStyleSet / applySpacingSet` return a new design (and, for
  style/spacing/defaults, the document style overrides that realise
  them: `designStyleOverrides(design)` derives Normal/heading/quote/
  link character styles from colours+fonts+spacing+defaults, merged
  under the user's own custom styles so user edits win).
- `.thmx` round-trip: `themeToThmxXml` emits an OOXML <!-- req:document-design-0010 -->
  `a:theme` document (clrScheme + fontScheme + effect scheme name);
  `parseThmxXml` reads one back (sysClr lastClr / srgbClr, major/
  minor latin typefaces). The bar wraps/unwraps the zip container
  with the existing jszip dependency (theme/theme1.xml +
  [Content_Types].xml + _rels/.rels).
- Saved themes: `normalizeSavedThemes` for the localStorage library <!-- req:document-design-0011 -->
  (`dockflow-document-themes`); Save current theme appends, gallery
  lists built-ins + saved, delete removes saved.
- Template defaults: Set as default stores the design in <!-- req:document-design-0012 -->
  localStorage (`dockflow-document-default-design`); new untitled
  documents seed from it (DocumentPanel). Reset restores the stock
  design (or the stored template default when one exists — two
  explicit actions).
- Rendering helpers: `designCssVariables(design)` (accent, text, <!-- req:document-design-0013 -->
  background, hyperlink, heading/body fonts, effects shadow) for the
  editor page surface; `pageBackgroundCss`, `watermarkCss`-style
  descriptors consumed by the editor overlay; cover/table/list
  galleries reuse the same variables (document.css table header,
  blockquote, link, heading colours read `--doc-*` with stock
  fallbacks).
- `designTypst(design, escape)` — preamble clauses: page fill + <!-- req:document-design-0014 -->
  background (gradient/pattern/picture approximated as fill +
  background content), watermark as page background content
  (rotated text / image), page border as a stroked rect in the
  background, heading/body font + text colour + link colour show
  rules, paragraph spacing. Emitted only when a design exists and
  (for background/watermark/border) `printBackground` is on;
  otherwise the screen-only design still styles the editor.

## Server (`document.design.*`, auto-MCP) <!-- req:document-design-0015 -->

- `catalogue` — themes/colour sets/font pairs/effects/style sets/ <!-- req:document-design-0016 -->
  spacing sets/watermarks/border art/patterns.
- `design` — normalise a design, return style overrides + CSS <!-- req:document-design-0017 -->
  variables + Typst clauses.
- `themeFile` — parse `.thmx` theme XML or build it from a design. <!-- req:document-design-0018 -->

Page-setup zod gains a bounded `design` object; the Typst preamble <!-- req:document-design-0019 -->
appends design clauses. State persistence unchanged otherwise.

## UI <!-- req:document-design-0020 -->

Transient `DocumentDesignBar` from a Design toolbar submenu <!-- req:document-design-0021 -->
(Themes, Colours, Fonts, Effects, Style set, Spacing, Watermark,
Page colour, Page borders, Set as default, Reset): gallery grids
with live mini-previews (heading/body/accent swatches), custom
colour editors (react-colorful via hex fields + swatches), heading/
body font pickers, watermark text/picture controls, page background
kind + controls, border controls, print-background toggle, save/
browse/delete themes. Applying a design writes `pageSetup.design`
(+ synced `fontFamily`/`fontSizePt` defaults) through the existing
`onPageSetup`; the editor page renders background, watermark
overlay, border frame and `--doc-*` variables live. EN/CS/SK
strings in parity.

## Verification <!-- req:document-design-0022 -->

Unit tests `.dev/tests/unit/document-design.test.ts`: catalogue coverage, <!-- req:document-design-0023 -->
normalisation junk repair, apply operations, style overrides,
spacing/style-set effects, thmx XML round-trip + foreign parse,
saved-theme normalisation, CSS variables, Typst emission incl.
print-background gating. Real Typst compile of a designed document.
Biome + bun-build on touched files.
