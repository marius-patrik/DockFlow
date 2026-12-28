# Slide slice 10 — Insert: Slides / Tables / Images (§3.1)

Status: built (2026-12-27), merge-pending stacked on slice 9.
Parity 97 checked / 499 open. No new dependencies, no profile
special cases.

## Scope

PowerPoint Insert §3.1:

- New Slide entry in the Insert section (same op as Home).
- Table grid picker (10 × 8 hover preview) + Insert Table dialog
  (exact rows/columns).
- Draw Table: drag the outer border on the canvas, click inside to
  add row/column dividers, eraser removes the nearest divider;
  unequal column widths / row heights persist in the model.
- Excel spreadsheet embed: embedded workbook shape with editable
  cells and formula evaluation (`=SUM(A1:A3)`, arithmetic, cell refs);
  PPTX export writes the computed table (OLE embed is a stated
  partial — no OLE container writer in the stack).
- Pictures from device: multi-select, all common formats, fitted to
  the slide keeping aspect, cascaded when several arrive at once.
- Stock images: built-in licence-safe generated catalogue with
  categories + search (no external service, works offline).
- Online pictures: Creative Commons search via Openverse (server,
  SSRF-guarded fetch); Bing provider stated as needs-key.
- Icons-as-pictures: built-in icon catalogue inserted as picture
  shapes; cloud (OneDrive/SharePoint) stated unavailable (no
  account connection) — box stays open with the partial annotated.
- Screenshot: full-window capture (getDisplayMedia) + screen
  clipping (drag a region over the captured frame).
- Photo album: create a deck from images — layout (1/2/4 per slide),
  frame shape, captions, order, rotate, brightness/contrast/B&W.
- Image placeholder insert + replace picture keeping crop/format:
  crop fields in the model, canvas crop rendering, PPTX `srcRect`
  crop round-trip.

## Contract

Model (`src/lib/slide-model.ts`, all defaulted): table gains
`colWidthsIn` / `rowHeightsIn` / `embeddedSheet` (name + formula
cells); shape gains `cropLeftPct/Right/Top/Bottom`,
`imageBrightness`, `imageContrast`, `imageGrayscale`,
`frameShape` (rect/rounded/oval), `picturePlaceholder`.

`src/lib/slide-insert.ts` (pure, shared client/server):
`TABLE_GRID_COLS/ROWS`, `makeInsertTable(rows, cols, deck)`,
`drawnTableShape(rect, colDividers, rowDividers)`,
`eraseNearestDivider(dividers, at)`, `evaluateSheetCells(rows)`
(formulas → display values), `makeEmbeddedSheetShape()`,
`fitPictureSize(natural, deck, index)`, `makePictureShape(...)`,
`STOCK_IMAGES` + `searchStockImages(query, category)` (generated
SVG data URLs), `ICON_PICTURES` + `makeIconPicture(id)`,
`parseOnlinePictureResults(json)` (Openverse shape),
`clipRect(frame, drag)` for screen clipping,
`buildPhotoAlbumDeck(images, options)`,
`makePicturePlaceholder(deck)`, `replacePicture(shape, dataUrl)`.

Server (auto-MCP): `presentations.insertCatalogue` (stock, icons,
online providers with honest status), `presentations.insertTable`
(grid/dialog/drawn geometry → shape), `presentations.insertPicture`
(fit + placeholder replace), `presentations.photoAlbum` (deck from
images), `presentations.onlinePictures` (Openverse CC search via
the shared SSRF-guarded upstream fetch).

Panel: new Insert section in the inspector — New Slide, table grid
picker + dialog, Draw Table mode (canvas drag + divider clicks +
eraser), embedded spreadsheet, pictures multi-select, stock search,
online search, icons, screenshot/clipping, photo album builder,
placeholder + replace-picture on selected image.

Honest partials: OLE embed writes computed table to PPTX (no OLE
container); cloud pictures need a Microsoft account connection that
does not exist; stock catalogue is generated art, not photography;
screenshot uses the browser display-media picker (the OS chooses
the window, no in-app window gallery).
