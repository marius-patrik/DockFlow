# Document requirements — Insert > Header & Footer <!-- req:document-header-footer-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-header-footer-0002 -->
parity state and open clauses live in [document.md](document.md)
(§3 Header & Footer). No profile special cases.

No new dependencies, no profile special cases. <!-- req:document-header-footer-0003 -->

## Model <!-- req:document-header-footer-0004 -->

`PageSetup` (shared contract, `packages/client/src/lib/document-types.ts`) carries an <!-- req:document-header-footer-0005 -->
optional `headerFooter: HeaderFooterConfig`. The legacy `header` /
`footer` strings and `pageNumbers` boolean stay as the synced summary
(centre zones + page-number enablement) so the sidebar, old saves and
the wire shape keep working; `headerFooterConfig(setup)` derives a
full config from the legacy fields when the config is absent.

<!-- req:document-header-footer-0006 -->

```ts
interface HeaderFooterZones { left: string; center: string; right: string }
interface HeaderFooterVariant { header: HeaderFooterZones; footer: HeaderFooterZones }
interface HeaderFooterConfig {
  header: HeaderFooterZones;          // primary header, three zones
  footer: HeaderFooterZones;          // primary footer, three zones
  differentFirstPage: boolean;
  firstPage: HeaderFooterVariant;     // used on page 1 when enabled
  differentOddEven: boolean;
  evenPage: HeaderFooterVariant;      // used on even pages when enabled
  linkToPrevious: boolean;            // section inheritance flag (§12)
  pageNumber: {
    enabled: boolean;
    position: 'top' | 'bottom' | 'margin-left' | 'margin-right';
    alignment: 'left' | 'center' | 'right';
    format: 'decimal' | 'roman-lower' | 'roman-upper'
          | 'letter-lower' | 'letter-upper';
    startAt: number | null;           // null = continue from previous
    chapter: boolean;                 // prefix chapter number
    chapterSeparator: '-' | '.' | ':' | '–';
  };
}
```

Zone text carries field tokens, resolved at render/export time: <!-- req:document-header-footer-0007 -->
`{page}`, `{pages}`, `{title}`, `{author}`, `{chapter}`, `{date}`,
`{time}`. "Current position" page-number insert writes the `{page}`
token into the zone being edited (Word's field at the cursor).

## Engine — `packages/client/src/lib/document/header-footer.ts` (pure) <!-- req:document-header-footer-0008 -->

- `normalizeHeaderFooter(value, legacy?)` — junk repair: unknown <!-- req:document-header-footer-0009 -->
  enums fall back, zone text capped, `startAt` clamped 1–9999 or null.
- `headerFooterConfig(setup)` — config or legacy-derived config. <!-- req:document-header-footer-0010 -->
- `syncLegacyHeaderFooter(setup)` — config → legacy summary fields. <!-- req:document-header-footer-0011 -->
- Galleries as data: `HEADER_GALLERY`, `FOOTER_GALLERY`, <!-- req:document-header-footer-0012 -->
  `PAGE_NUMBER_GALLERY` (id, label, zones / page-number settings).
- `applyHeaderGallery` / `applyFooterGallery` / <!-- req:document-header-footer-0013 -->
  `applyPageNumberGallery`, `removeHeader` / `removeFooter` /
  `removePageNumbers`.
- `formatPageNumber(value, format, chapter?)` — decimal, roman, <!-- req:document-header-footer-0014 -->
  letters (A…Z, AA…), optional chapter prefix.
- `resolveHeaderFooter(config, context)` — picks the variant for a <!-- req:document-header-footer-0015 -->
  page (first → even → primary), renders tokens, folds the page
  number into the top/bottom zone at its alignment, and returns
  margin page numbers separately. Context: page, totalPages, title,
  author, chapter title/number, date, locale.
- `headerFooterTypst(config)` — Typst `header:` / `footer:` clauses <!-- req:document-header-footer-0016 -->
  for `#set page(…)`: three-zone grid, `context` counters for
  `{page}`/`{pages}` (numbering pattern per format, chapter prefix
  via the heading counter), first-page and odd/even selection via
  the page counter, plus a `#counter(page).update(n)` line when
  `startAt` is set. Token text is escaped by the caller-supplied
  escaper so the engine stays dependency-free.

## Persistence <!-- req:document-header-footer-0017 -->

- Server `pageSetupInput` accepts the optional config (bounded zod); <!-- req:document-header-footer-0018 -->
  document state round-trips it in Postgres settings.
- Local mirror schema accepts it optionally (old mirrors still load). <!-- req:document-header-footer-0019 -->
- `normalizePageSetup` normalises it; `wirePageSetup` passes it <!-- req:document-header-footer-0020 -->
  through; `applyPageSetupToTypstSource` is unchanged (the server
  preamble emits header/footer from the wire config).
- Typst preamble: config present → engine clauses; absent → the <!-- req:document-header-footer-0021 -->
  existing legacy header/footer/numbering emission, byte-identical.

## Server — auto-MCP <!-- req:document-header-footer-0022 -->

- `document.insert.headerFooterCatalogue` — the three galleries. <!-- req:document-header-footer-0023 -->
- `document.insert.headerFooter` — `{ config, context? }` → <!-- req:document-header-footer-0024 -->
  normalised config, resolved page-1/page-2 preview, Typst clauses.

## UI <!-- req:document-header-footer-0025 -->

Transient `DocumentHeaderFooterBar` (insert-bar pattern, no in-panel <!-- req:document-header-footer-0026 -->
toolbar) opened from Insert > Header / Footer / Page number:
gallery presets, three zone editors for the active variant
(primary / first page / even page), token insert buttons (incl.
`{page}` at the cursor = current position), different-first-page /
different-odd-even / link-to-previous toggles, remove header /
footer / page numbers, and page-number position, alignment, format,
start-at / continue and chapter-numbering controls, with a live
resolved preview. EN/CS/SK strings, i18n parity gated.

The editor page surface renders the resolved page-1 header/footer <!-- req:document-header-footer-0027 -->
zones (three-column) and margin page number instead of the legacy
centred strings. Sidebar header/footer text fields keep editing the
centre zones through the legacy sync.

## Partials (annotated in parity) <!-- req:document-header-footer-0028 -->

- One section per document today: `linkToPrevious` is stored and <!-- req:document-header-footer-0029 -->
  resolved, section breaks (§12) are the follow-up that makes
  multiple sections carry distinct configs.
- `{chapter}` in the editor preview resolves from context only; <!-- req:document-header-footer-0030 -->
  Typst export reads the live heading counter.
