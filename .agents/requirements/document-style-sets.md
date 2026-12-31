# Document requirements — styles & style sets (§13) <!-- req:document-style-sets-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-style-sets-0002 -->
parity state and open clauses live in [document.md](document.md)
(§13 Styles & style sets). No profile special cases.

## Model <!-- req:document-style-sets-0003 -->

- `DocumentStyle` (existing, `packages/client/src/lib/document/styles.ts`) gains <!-- req:document-style-sets-0004 -->
  optional `linkedId` (paragraph↔character pair), `latent`
  (semi-hidden until used) and `unhideWhenUsed`. Normalisation fills
  defaults; old saves stay valid.
- Built-in catalogue covers Word's paragraph styles (Normal, <!-- req:document-style-sets-0005 -->
  Heading 1–9, Title, Subtitle, Quote, Intense Quote, Caption, List
  Paragraph, TOC 1–9, Index 1–9, Header, Footer, Footnote/Endnote
  Text + Reference, Bibliography, Table of Figures/Authorities,
  Line Number, No Spacing, Body Text variants, salutation/closing)
  and character styles (Emphasis family, Strong, Book Title,
  Hyperlink, Followed Hyperlink, HTML Code, …). Latent entries ship
  `recommended: false, quickStyle: false, latent: true,
  unhideWhenUsed: true` and surface in Recommended/gallery once used.
- Heading 7–9 are paragraph styles with outline levels 7–9 (the <!-- req:document-style-sets-0006 -->
  heading node carries levels 1–6); applying them keeps a paragraph
  node with the style id, so rendering, TOC depth and round-trip
  carry the level.

## Style sets <!-- req:document-style-sets-0007 -->

- A set is data (`packages/client/src/lib/document/style-sets/`): id, name, <!-- req:document-style-sets-0008 -->
  description, `docDefaults` (font family/size, line spacing, space
  after, colour) and built-in style overrides. Built-in sets:
  Default, Distinctive, Elegant, Fancy, Manuscript, Newsprint,
  Perspective, Simple, Traditional, Word 2003, Word 2010, Word 2013.
- `applyStyleSet(custom, set)` replaces built-in overrides with the <!-- req:document-style-sets-0009 -->
  set's (Normal override carries docDefaults) and keeps user styles;
  the document restyles live through the generated stylesheet, and
  direct formatting keeps winning per property.
- `resetToStyleSet(set)` returns exactly the set's overrides (user <!-- req:document-style-sets-0010 -->
  styles and prior modifications dropped) — Word "reset to template".
- `saveAsStyleSet(name, custom, suffix)` captures current overrides <!-- req:document-style-sets-0011 -->
  + user styles as a named set. Saved sets and the active set id <!-- req:document-style-sets-0012 -->
  persist with the document (`DocumentStateData.styleSets` / <!-- req:document-style-sets-0013 -->
  `activeStyleSetId`, localStorage mirror + Postgres settings blob,
  server-normalised, max 50 sets).
- Gallery ordering is `priority` (uiPriority); `quickStyle` is <!-- req:document-style-sets-0014 -->
  show-in-gallery, `hidden` restricts, `latent`+`unhideWhenUsed`
  hides until first use. `visibleStyles(catalogue, filter, inUse)`
  is the one visibility/order rule for pane and gallery.

## Semantics <!-- req:document-style-sets-0015 -->

- Linked styles: applying a linked paragraph style to a partial <!-- req:document-style-sets-0016 -->
  selection applies its character twin; a full-paragraph selection
  applies the paragraph style (Word behaviour).
- Precedence: docDefaults < based-on chain < style < character <!-- req:document-style-sets-0017 -->
  style < direct formatting, per property (`resolveWithDirect`).
- Clear direct formatting keeps style ids and drops direct <!-- req:document-style-sets-0018 -->
  paragraph/character formatting; clear style returns the paragraph
  to Normal and drops the character style, keeping direct
  formatting. Both are pure doc transforms + editor commands.
- Style separator: a hidden paragraph mark (`styleSeparator` attr) <!-- req:document-style-sets-0019 -->
  joins two paragraph styles on one visual line; Typst emits the
  run inline, docx styles.xml carries the definitions.
- Next-style chaining on Enter and style keyboard shortcuts are <!-- req:document-style-sets-0020 -->
  live in the editor; the engine exposes `nextStyleId` and the
  shortcut catalogue so server/MCP see the same rules.

## Round-trip <!-- req:document-style-sets-0021 -->

- Typst: definitions + `// dockflow-styles:` marker (existing) now <!-- req:document-style-sets-0022 -->
  include latent/linked flags and a custom Normal (docDefaults).
- docx: `stylesXml(catalogue)` emits a WordprocessingML <!-- req:document-style-sets-0023 -->
  `word/styles.xml` part — docDefaults, latentStyles exceptions,
  style definitions with basedOn/next/link/uiPriority/qFormat/
  semiHidden/unhideWhenUsed — and `parseStylesXml` reads it back;
  round-trip is unit-tested. Pandoc remains the docx body converter.

## Surfaces <!-- req:document-style-sets-0024 -->

- Styles pane: style-set gallery (preview swatches, apply, reset, <!-- req:document-style-sets-0025 -->
  save-as with name), latent-aware filters, linked indicator,
  clear-direct / clear-style / style-separator actions.
- Server: `document.styles.*` tRPC procedures (catalogue, sets, <!-- req:document-style-sets-0026 -->
  apply, reset, saveAs, resolve, clearDirect, clearStyle,
  stylesXml, parseStylesXml) — auto-MCP like every procedure.
- i18n EN/CS/SK for every new string. No new dependencies. <!-- req:document-style-sets-0027 -->
