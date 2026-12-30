# Document requirements — Insert > Header & Footer

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§3 Header & Footer). No profile special cases.

No new dependencies, no profile special cases.

## Model

`PageSetup` (shared contract, `packages/client/src/lib/document-types.ts`) carries an
optional `headerFooter: HeaderFooterConfig`. The legacy `header` /
`footer` strings and `pageNumbers` boolean stay as the synced summary
(centre zones + page-number enablement) so the sidebar, old saves and
the wire shape keep working; `headerFooterConfig(setup)` derives a
full config from the legacy fields when the config is absent.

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

Zone text carries field tokens, resolved at render/export time:
`{page}`, `{pages}`, `{title}`, `{author}`, `{chapter}`, `{date}`,
`{time}`. "Current position" page-number insert writes the `{page}`
token into the zone being edited (Word's field at the cursor).

## Engine — `packages/client/src/lib/document/header-footer.ts` (pure)

- `normalizeHeaderFooter(value, legacy?)` — junk repair: unknown
  enums fall back, zone text capped, `startAt` clamped 1–9999 or null.
- `headerFooterConfig(setup)` — config or legacy-derived config.
- `syncLegacyHeaderFooter(setup)` — config → legacy summary fields.
- Galleries as data: `HEADER_GALLERY`, `FOOTER_GALLERY`,
  `PAGE_NUMBER_GALLERY` (id, label, zones / page-number settings).
- `applyHeaderGallery` / `applyFooterGallery` /
  `applyPageNumberGallery`, `removeHeader` / `removeFooter` /
  `removePageNumbers`.
- `formatPageNumber(value, format, chapter?)` — decimal, roman,
  letters (A…Z, AA…), optional chapter prefix.
- `resolveHeaderFooter(config, context)` — picks the variant for a
  page (first → even → primary), renders tokens, folds the page
  number into the top/bottom zone at its alignment, and returns
  margin page numbers separately. Context: page, totalPages, title,
  author, chapter title/number, date, locale.
- `headerFooterTypst(config)` — Typst `header:` / `footer:` clauses
  for `#set page(…)`: three-zone grid, `context` counters for
  `{page}`/`{pages}` (numbering pattern per format, chapter prefix
  via the heading counter), first-page and odd/even selection via
  the page counter, plus a `#counter(page).update(n)` line when
  `startAt` is set. Token text is escaped by the caller-supplied
  escaper so the engine stays dependency-free.

## Persistence

- Server `pageSetupInput` accepts the optional config (bounded zod);
  document state round-trips it in Postgres settings.
- Local mirror schema accepts it optionally (old mirrors still load).
- `normalizePageSetup` normalises it; `wirePageSetup` passes it
  through; `applyPageSetupToTypstSource` is unchanged (the server
  preamble emits header/footer from the wire config).
- Typst preamble: config present → engine clauses; absent → the
  existing legacy header/footer/numbering emission, byte-identical.

## Server — auto-MCP

- `document.insert.headerFooterCatalogue` — the three galleries.
- `document.insert.headerFooter` — `{ config, context? }` →
  normalised config, resolved page-1/page-2 preview, Typst clauses.

## UI

Transient `DocumentHeaderFooterBar` (insert-bar pattern, no in-panel
toolbar) opened from Insert > Header / Footer / Page number:
gallery presets, three zone editors for the active variant
(primary / first page / even page), token insert buttons (incl.
`{page}` at the cursor = current position), different-first-page /
different-odd-even / link-to-previous toggles, remove header /
footer / page numbers, and page-number position, alignment, format,
start-at / continue and chapter-numbering controls, with a live
resolved preview. EN/CS/SK strings, i18n parity gated.

The editor page surface renders the resolved page-1 header/footer
zones (three-column) and margin page number instead of the legacy
centred strings. Sidebar header/footer text fields keep editing the
centre zones through the legacy sync.

## Partials (annotated in parity)

- One section per document today: `linkToPrevious` is stored and
  resolved, section breaks (§12) are the follow-up that makes
  multiple sections carry distinct configs.
- `{chapter}` in the editor preview resolves from context only;
  Typst export reads the live heading counter.
