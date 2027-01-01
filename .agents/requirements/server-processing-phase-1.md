# Server processing — phase 1: PDF + Typst serialization <!-- req:server-processing-phase-1-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Rule: everything through the server, client frontend only (AGENTS.md). <!-- req:server-processing-phase-1-0002 -->

## Scope <!-- req:server-processing-phase-1-0003 -->

Server-side (tRPC, session required): <!-- req:server-processing-phase-1-0004 -->

1. **pdf-lib operations** — page count, form-field listing, merge, reorder/ <!-- req:server-processing-phase-1-0005 -->
   delete/duplicate, split by range, rotate, AcroForm fill/flatten,
   redaction cover, redaction rasterised-page assembly.
2. **pdf.js text extraction** — page-by-page text lines plus the heuristic <!-- req:server-processing-phase-1-0006 -->
   flow into a Tiptap JSON document (`extractedTextToTiptap`).
3. **Tiptap ↔ Typst serialization** — Tiptap JSON → Typst source, Typst <!-- req:server-processing-phase-1-0007 -->
   source → Tiptap JSON, page-setup preamble generation/application.

Client-side by design (interactive rendering / UI derivation, latency): <!-- req:server-processing-phase-1-0008 -->
PDF page rendering + text layer + search highlighting (pdf.js in the lazy
panel chunk), redaction-box drawing and page rasterisation to PNG (canvas),
outline + plain-text derivation from the already-loaded editor document,
all editor state.

## Contract <!-- req:server-processing-phase-1-0009 -->

All procedures live on the existing `document` router <!-- req:server-processing-phase-1-0010 -->
(`packages/server/src/document.ts`), `protectedProcedure`. Binary payloads travel
as base64 strings (the established convention: `convert`, `compileTypst`,
`readFile`/`writeFile`/`upload`). Inputs are zod-validated with caps:
48 MB base64 per PDF (~36 MB decoded, matching `MAX_UPLOAD_BASE64`),
merge total across parts, page-order/rect/field counts bounded.
Non-PDF input fails with `BAD_REQUEST` ("Not a PDF file"); operation
errors surface their message as `BAD_REQUEST`.

### `document.pdf.*` <!-- req:server-processing-phase-1-0011 -->

<!-- req:server-processing-phase-1-0012 -->

| Procedure | Input | Output |
| --- | --- | --- |
| `inspect` | `{ dataBase64 }` | `{ pageCount, fields: PdfFormField[] }` | <!-- req:server-processing-phase-1-0028 -->
| `merge` | `{ partsBase64: string[] }` | `{ dataBase64, bytes, pageCount }` | <!-- req:server-processing-phase-1-0029 -->
| `reorder` | `{ dataBase64, order: number[] }` (1-based) | same | <!-- req:server-processing-phase-1-0030 -->
| `split` | `{ dataBase64, range: string }` (`"1-3,5"`) | same | <!-- req:server-processing-phase-1-0031 -->
| `rotate` | `{ dataBase64, page, deltaDegrees }` | same | <!-- req:server-processing-phase-1-0032 -->
| `fillForm` | `{ dataBase64, values: Record<string,string>, flatten }` | same | <!-- req:server-processing-phase-1-0033 -->
| `redactCover` | `{ dataBase64, rects: RedactRect[] }` | same | <!-- req:server-processing-phase-1-0034 -->
| `redactRasterized` | `{ dataBase64, replacements: [{ page, pngBase64, width, height }] }` | same | <!-- req:server-processing-phase-1-0035 -->
| `extractText` | `{ dataBase64 }` | `{ pages: ExtractedPdfPage[], doc: TiptapNode, pageCount }` | <!-- req:server-processing-phase-1-0036 -->

`PdfFormField = { name, type: 'text'|'checkbox'|'radio'|'dropdown'| <!-- req:server-processing-phase-1-0013 -->
'option-list'|'other', value, options?, readOnly }`.
`RedactRect = { page, x, y, w, h }` — 1-based page, page-relative
fractions, top-left origin as displayed.
`ExtractedPdfPage = { page, lines: string[], text: string }`.

### `document.typst.*` <!-- req:server-processing-phase-1-0014 -->

<!-- req:server-processing-phase-1-0015 -->

| Procedure | Input | Output |
| --- | --- | --- |
| `serialize` | `{ doc, pageSetup?, includePreamble? }` | `{ source, unsupported: string[] }` | <!-- req:server-processing-phase-1-0037 -->
| `parse` | `{ source }` | `{ doc: TiptapNode, unsupported: string[] }` | <!-- req:server-processing-phase-1-0038 -->
| `applyPreamble` | `{ body, pageSetup }` | `{ source }` | <!-- req:server-processing-phase-1-0039 -->

`compileTypst` gains optional `pageSetup`: the server applies the <!-- req:server-processing-phase-1-0016 -->
preamble before compiling, so the client sends body + setup.

`pageSetup` is the existing schema: `{ paper, marginCm, fontFamily, <!-- req:server-processing-phase-1-0017 -->
fontSizePt, header, footer, pageNumbers }`. `doc` is Tiptap JSON
(unknown, size-capped); `unsupported` lists node/mark types the
serializer dropped, exactly as the client implementation reported.

## Implementation map <!-- req:server-processing-phase-1-0018 -->

- `packages/server/src/pdf-operations.ts` — pdf-lib logic (moved from <!-- req:server-processing-phase-1-0019 -->
  , which is deleted).
- `packages/server/src/pdf-text-extraction.ts` — pdf.js legacy build under Bun <!-- req:server-processing-phase-1-0020 -->
  (`pdfjs-dist/legacy/build/pdf.mjs`, `standardFontDataUrl`/`cMapUrl`
  resolved from the installed package) + line reconstruction +
  `extractedTextToTiptap` (moved from ).
- `packages/server/src/tiptap-typst.ts` — serializer/parser/preamble (moved from <!-- req:server-processing-phase-1-0021 -->
  , which is deleted; outline/plain-text UI
  derivations move to `plugins/document/functions/document-outline.ts`).
-  — shared contract types (`PdfFormField`, <!-- req:server-processing-phase-1-0022 -->
  `RedactRect`, `TiptapNode`, `PageSetup`) + mirrored client interface
  extended with the new procedures.
- `PdfTools.tsx` / `DocumentPanel.tsx` — send bytes/edits, receive <!-- req:server-processing-phase-1-0023 -->
  results; no pdf-lib or serializer imports remain client-side, so
  pdf-lib leaves the client bundle entirely.

## Verification <!-- req:server-processing-phase-1-0024 -->

- `.dev/scripts/document-smoke.ts` exercises the server modules directly <!-- req:server-processing-phase-1-0025 -->
  (pdf-lib ops, serializer roundtrip, text extraction) — run by
  `bun run verify`.
- Build passes; client bundle contains no pdf-lib. <!-- req:server-processing-phase-1-0026 -->
- Behaviour preserved: same functions, same error messages, same <!-- req:server-processing-phase-1-0027 -->
  `unsupported` reporting; only the execution site changes.
