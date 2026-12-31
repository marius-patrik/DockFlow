# Document requirements — Insert > Illustrations > Pictures (Word parity §3) <!-- req:document-insert-pictures-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-insert-pictures-0002 -->
parity state and open clauses live in [document.md](document.md)
(§3 Pictures). No profile special cases.

## Engine — `packages/client/src/lib/document/picture-format.ts` (pure, no tiptap imports) <!-- req:document-insert-pictures-0003 -->

Shared by the editor picture bar and the server `document.insert.*` <!-- req:document-insert-pictures-0004 -->
procedures (auto-MCP), same pattern as `insert-pages.ts`.

- `PICTURE_FORMATS` — format catalogue as data: png/jpg/gif/bmp/webp/svg <!-- req:document-insert-pictures-0005 -->
  render natively in the browser; tiff converts server-side (sharp) to
  png on insert; emf/wmf are listed with `supported: false`.
- `detectPictureFormat(bytes, name?)` — magic-byte detection <!-- req:document-insert-pictures-0006 -->
  (PNG/JPEG/GIF/BMP/WebP/TIFF, SVG by text sniff), extension fallback.
- `validatePictureInsert({ name, mime, sizeBytes })` — trust boundary: <!-- req:document-insert-pictures-0007 -->
  supported format + 25 MB cap, plain error strings.
- `PictureFormat` — the formatting model stored on the image node: <!-- req:document-insert-pictures-0008 -->
  `widthCm`/`heightCm` (null = natural), `lockAspect`, `crop`
  (left/top/right/bottom percent), `brightness`/`contrast`/`saturation`
  (-100..100), `borderColor` + `borderWidthPt`, `altText`, `decorative`.
  `normalizePictureFormat` repairs junk (clamps, crop opposite sides
  sum < 95%, hex colour only, alt capped).
- `resizePicture(format, patch, naturalAspect)` — Word size-dialog <!-- req:document-insert-pictures-0009 -->
  maths: with lock aspect, editing one side derives the other.
- `cropForAspect(naturalWidth, naturalHeight, ratio)` — centred crop <!-- req:document-insert-pictures-0010 -->
  percentages for the aspect-ratio presets (1:1, 4:3, 3:2, 16:9);
  `null` ratio clears the crop.
- `resetPictureFormat(format, naturalWidth, naturalHeight)` — back to <!-- req:document-insert-pictures-0011 -->
  natural size (capped at the 16 cm text width), no crop/corrections/
  border; alt text and decorative flag survive (Word reset keeps them).
- `compressPlan({ naturalWidth, naturalHeight, widthCm, ppi })` — <!-- req:document-insert-pictures-0012 -->
  target pixel size for a print resolution (96/150/220/330 ppi),
  never upscales.
- `pictureCssStyle(format)` — editor rendering: width/height in cm, <!-- req:document-insert-pictures-0013 -->
  `filter` for corrections/colour, `clip-path: inset(...)` for crop,
  border. One pure function so editor, HTML export and tests agree.
- `altTextFromFilename(name)` — humanised default alt text. <!-- req:document-insert-pictures-0014 -->

## Server — `document.insert.*` (protected, zod-bounded, auto-MCP) <!-- req:document-insert-pictures-0015 -->

- `pictureFormats` — the catalogue. <!-- req:document-insert-pictures-0016 -->
- `picturePrepare` — base64 bytes + name (+ optional compress <!-- req:document-insert-pictures-0017 -->
  `{ widthCm, ppi }`) in; sharp reads metadata, converts TIFF to PNG,
  applies the compress resize; returns `{ dataUrl, mime, format,
  width, height, converted }`. EMF/WMF and oversize are refused.
  File parsing/conversion stays server-side (maintainer rule); the client
  only reads the picked file's bytes.
- `pictureFormat` — normalize a format object (agents format pictures <!-- req:document-insert-pictures-0018 -->
  with the identical engine the UI runs).

## UI — `packages/client/src/components/document/DocumentPictureBar.tsx` <!-- req:document-insert-pictures-0019 -->

Transient bar (find/insert-bar pattern, no in-panel toolbar), opened by <!-- req:document-insert-pictures-0020 -->
the Insert image toolbar action (now a submenu: Picture… opens the bar):

- Insert from file (multi-select), from clipboard <!-- req:document-insert-pictures-0021 -->
  (`navigator.clipboard.read`, plain error when unavailable), from
  camera (`capture` file input). Paste and drag-drop into the editor
  route through the same prepare path.
- With a picture selected: size width/height cm + lock aspect ratio + <!-- req:document-insert-pictures-0022 -->
  reset, crop sliders + aspect presets, brightness/contrast/saturation
  sliders, border colour/width, alt text + decorative toggle,
  change picture (keeps size/format), compress at a chosen ppi
  (server resize replaces the source, cropped areas stay in the file).

The image node gains a `pictureFormat` attribute (custom Image <!-- req:document-insert-pictures-0023 -->
extension in `packages/client/src/components/document/picture-extension.ts`):
`data-picture-format` JSON in HTML, style from `pictureCssStyle`.
Typst serializer emits `width:` from `widthCm` and the alt text;
data-URL pictures keep the existing placeholder behaviour in Typst
export (annotated in parity).
