# Document Fields (§11) — contract

Status: built 2026-12-27 (parity 285 checked / 504 open); content
controls built 2026-12-28 (`.agents/notes/plans/document-content-controls.md`),
legacy form-field protection live verification remains open.

Word field system for the Document panel: one shared engine
(`packages/client/src/lib/document/fields.ts`), an inline atom node in the editor, a
Fields bar (Insert → Field), and `document.fields.*` tRPC procedures
(auto-projected to MCP). No new dependencies, no profile special cases.

## Model

A field is `{ instruction, result, locked }`:

- `instruction` — Word field code without braces, e.g.
  `DATE \@ "dd MMMM yyyy"`, `REF Intro \h`, `SEQ Figure \* ARABIC`,
  `IF { MERGEFIELD City } = "Example City" "home" "away"` (nested braces
  are kept as text in the instruction; evaluation resolves the common
  nested MERGEFIELD/REF/DOCVARIABLE forms).
- `result` — last computed display text; preserved verbatim while the
  field is locked, and formatting is preserved on update when the
  instruction carries `\* MERGEFORMAT`.
- `locked` — update skips locked fields (Ctrl+F11 / Ctrl+Shift+F11).

In the document JSON a field is an inline atom node
`{ type: 'field', attrs: { instruction, result, locked } }`; in HTML it
round-trips as `<span data-field data-result data-locked>result</span>`.

## Engine (`packages/client/src/lib/document/fields.ts`)

- `FIELD_CATALOGUE` — every §11 field type with category
  (date-time, document-information, document-automation, equations,
  index-tables, links-references, mail-merge, numbering, user-information),
  a one-line description, its switches, and an honest status:
  `supported` (evaluates from context), `partial` (evaluates with a
  stated limit), `status-only` (result states why: OLE, DRM-style
  embedding, printer codes, external linked content).
- `parseFieldInstruction(text)` — name, positional arguments (quoted
  strings, nested `{ … }` kept whole), switches (`\#`, `\@`, `\*`,
  `\p`, `\h`, `\n`, `\r`, `\c`, `\s`, `\l`, `\w`, `\t`, `\!`, …).
  Junk-tolerant: unknown names parse and evaluate to a stated
  `Error! Unknown field` result instead of throwing.
- `evaluateField(instruction, context)` — pure. Context carries:
  `now` (ISO), document properties (author/title/subject/keywords/
  comments/filename/filePath/fileSize/template/lastSavedBy/revNum/
  createDate/saveDate/printDate/editMinutes), user (name/initials/
  address), counts (words/chars/pages/sections/sectionPages), `page`,
  `section`, bookmarks (`name → { text, page, paragraphNumber }`),
  variables (DOCVARIABLE), custom properties, merge record + record
  number, prompt answers (ASK/FILLIN), sequence counters (mutated copy
  returned for SEQ/LISTNUM/AUTONUM ordering), style-reference texts,
  note numbers, table values for FORMULA aggregates.
- Format switches: `\#` numeric picture (`#,##0.00`, `0%`, currency
  prefix, negative section after `;`), `\@` date-time picture
  (`yyyy MM dd MMMM dddd HH mm ss tt`), `\*` general format
  (CAPS, FirstCap, Upper, Lower, Roman/roman, Arabic, Alphabetic/
  alphabetic, Ordinal, CardText-ish digit words for small numbers,
  MergeFormat/CharFormat as preserve flags).
- FORMULA (`= …`): arithmetic with `+ - * / ^ % ( )`, comparisons,
  and `SUM/AVERAGE/COUNT/MIN/MAX/PRODUCT/ROUND/ABS/INT/MOD/SIGN`
  over literal numbers or context table values (`ABOVE/LEFT/BELOW/
  RIGHT` resolve from context). No `eval`.
- Document operations over doc JSON: `collectFields` (document order,
  with block index), `updateAllFields(doc, context)` (locked fields
  keep results; SEQ counters advance in order; SET writes bookmarks
  for later REF), `fieldNavigation` (next/previous index),
  `unlinkField` (result becomes plain text), `normalizeField`.
- `fieldTypst(field)` — Typst clause for export: PAGE/NUMPAGES use
  the page counter, everything else emits the escaped result text.

## Editor

- `FieldNode` inline atom (`field-extension.ts`): shaded result
  (always/never/when-selected via editor class), field-code view
  (Alt+F9) shows `{ INSTRUCTION }` instead of the result.
- Fields bar (`DocumentFieldsBar.tsx`, Insert → Field…): category +
  field picker (the Field dialog), instruction editor with live
  preview, insert, update all (F9), toggle codes (Alt+F9), shading
  select, lock/unlock/unlink, previous/next field (Shift+F11 / F11),
  update-before-print toggle stored with view settings.
- Keys in the editor: Ctrl+F9 inserts an empty field and opens the
  bar, F9 updates all fields, Alt+F9 toggles codes, F11/Shift+F11
  move between fields, Ctrl+F11 locks, Ctrl+Shift+F11 unlocks,
  Ctrl+Shift+F9 unlinks the selected field.

## Server (auto-MCP)

`document.fields.catalogue`, `document.fields.parse`,
`document.fields.evaluate`, `document.fields.update` (doc JSON in,
updated doc + per-field report out). Pure computation, bounded zod.

## Honest limits

- Content controls (structured document tags) live in
  `.agents/notes/plans/document-content-controls.md`; legacy form-field
  protection interplay is built and unit-tested, live-editor
  verification stays open (§11 box 720).
- EMBED/LINK/SHAPE/DATABASE/INCLUDETEXT/INCLUDEPICTURE/BARCODE/
  DISPLAYBARCODE/MERGEBARCODE/PRIVATE/PRINT evaluate to a stated
  status result; no OLE, printer-code, or external-content execution.
- TOC/INDEX/TOA/BIBLIOGRAPHY fields insert their generated entries
  from context when supplied (References tab owns generation);
  RD/TA/TC/XE are hidden entry fields with empty results.
- ASK/FILLIN read prompt answers from context; the bar supplies
  defaults instead of modal prompts during update-all.
