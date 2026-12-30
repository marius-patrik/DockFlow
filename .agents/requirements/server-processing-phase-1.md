# Server processing — phase 1: PDF + Typst serialization

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Rule: everything through the server, client frontend only (AGENTS.md).

## Scope

Server-side (tRPC, session required):

1. **pdf-lib operations** — page count, form-field listing, merge, reorder/
   delete/duplicate, split by range, rotate, AcroForm fill/flatten,
   redaction cover, redaction rasterised-page assembly.
2. **pdf.js text extraction** — page-by-page text lines plus the heuristic
   flow into a Tiptap JSON document (`extractedTextToTiptap`).
3. **Tiptap ↔ Typst serialization** — Tiptap JSON → Typst source, Typst
   source → Tiptap JSON, page-setup preamble generation/application.

Client-side by design (interactive rendering / UI derivation, latency):
PDF page rendering + text layer + search highlighting (pdf.js in the lazy
panel chunk), redaction-box drawing and page rasterisation to PNG (canvas),
outline + plain-text derivation from the already-loaded editor document,
all editor state.

## Contract

All procedures live on the existing `document` router
(`packages/server/src/document.ts`), `protectedProcedure`. Binary payloads travel
as base64 strings (the established convention: `convert`, `compileTypst`,
`readFile`/`writeFile`/`upload`). Inputs are zod-validated with caps:
48 MB base64 per PDF (~36 MB decoded, matching `MAX_UPLOAD_BASE64`),
merge total across parts, page-order/rect/field counts bounded.
Non-PDF input fails with `BAD_REQUEST` ("Not a PDF file"); operation
errors surface their message as `BAD_REQUEST`.

### `document.pdf.*`

| Procedure | Input | Output |
| --- | --- | --- |
| `inspect` | `{ dataBase64 }` | `{ pageCount, fields: PdfFormField[] }` |
| `merge` | `{ partsBase64: string[] }` | `{ dataBase64, bytes, pageCount }` |
| `reorder` | `{ dataBase64, order: number[] }` (1-based) | same |
| `split` | `{ dataBase64, range: string }` (`"1-3,5"`) | same |
| `rotate` | `{ dataBase64, page, deltaDegrees }` | same |
| `fillForm` | `{ dataBase64, values: Record<string,string>, flatten }` | same |
| `redactCover` | `{ dataBase64, rects: RedactRect[] }` | same |
| `redactRasterized` | `{ dataBase64, replacements: [{ page, pngBase64, width, height }] }` | same |
| `extractText` | `{ dataBase64 }` | `{ pages: ExtractedPdfPage[], doc: TiptapNode, pageCount }` |

`PdfFormField = { name, type: 'text'|'checkbox'|'radio'|'dropdown'|
'option-list'|'other', value, options?, readOnly }`.
`RedactRect = { page, x, y, w, h }` — 1-based page, page-relative
fractions, top-left origin as displayed.
`ExtractedPdfPage = { page, lines: string[], text: string }`.

### `document.typst.*`

| Procedure | Input | Output |
| --- | --- | --- |
| `serialize` | `{ doc, pageSetup?, includePreamble? }` | `{ source, unsupported: string[] }` |
| `parse` | `{ source }` | `{ doc: TiptapNode, unsupported: string[] }` |
| `applyPreamble` | `{ body, pageSetup }` | `{ source }` |

`compileTypst` gains optional `pageSetup`: the server applies the
preamble before compiling, so the client sends body + setup.

`pageSetup` is the existing schema: `{ paper, marginCm, fontFamily,
fontSizePt, header, footer, pageNumbers }`. `doc` is Tiptap JSON
(unknown, size-capped); `unsupported` lists node/mark types the
serializer dropped, exactly as the client implementation reported.

## Implementation map

- `packages/server/src/pdf-operations.ts` — pdf-lib logic (moved from
  `packages/client/src/lib/document-pdf.ts`, which is deleted).
- `packages/server/src/pdf-text-extraction.ts` — pdf.js legacy build under Bun
  (`pdfjs-dist/legacy/build/pdf.mjs`, `standardFontDataUrl`/`cMapUrl`
  resolved from the installed package) + line reconstruction +
  `extractedTextToTiptap` (moved from `packages/client/src/lib/pdf-engine.ts`).
- `packages/server/src/tiptap-typst.ts` — serializer/parser/preamble (moved from
  `packages/client/src/lib/document-typst.ts`, which is deleted; outline/plain-text UI
  derivations move to `packages/client/src/lib/document-outline.ts`).
- `packages/client/src/lib/document.ts` — shared contract types (`PdfFormField`,
  `RedactRect`, `TiptapNode`, `PageSetup`) + mirrored client interface
  extended with the new procedures.
- `PdfTools.tsx` / `DocumentPanel.tsx` — send bytes/edits, receive
  results; no pdf-lib or serializer imports remain client-side, so
  pdf-lib leaves the client bundle entirely.

## Verification

- `.dev/scripts/document-smoke.ts` exercises the server modules directly
  (pdf-lib ops, serializer roundtrip, text extraction) — run by
  `bun run verify`.
- Build passes; client bundle contains no pdf-lib.
- Behaviour preserved: same functions, same error messages, same
  `unsupported` reporting; only the execution site changes.
