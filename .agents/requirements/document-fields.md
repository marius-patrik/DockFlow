# Document requirements — Fields (§11) <!-- req:document-fields-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-fields-0002 -->
parity state and open clauses live in [document.md](document.md)
(§11 Fields). No profile special cases.

Word field system for the Document panel: one shared engine <!-- req:document-fields-0003 -->
(`packages/client/src/lib/document/fields.ts`), an inline atom node in the editor, a
Fields bar (Insert → Field), and `document.fields.*` tRPC procedures
(auto-projected to MCP). No new dependencies, no profile special cases.

## Model <!-- req:document-fields-0004 -->

A field is `{ instruction, result, locked }`: <!-- req:document-fields-0005 -->

- `instruction` — Word field code without braces, e.g. <!-- req:document-fields-0006 -->
  `DATE \@ "dd MMMM yyyy"`, `REF Intro \h`, `SEQ Figure \* ARABIC`,
  `IF { MERGEFIELD City } = "Example City" "home" "away"` (nested braces
  are kept as text in the instruction; evaluation resolves the common
  nested MERGEFIELD/REF/DOCVARIABLE forms).
- `result` — last computed display text; preserved verbatim while the <!-- req:document-fields-0007 -->
  field is locked, and formatting is preserved on update when the
  instruction carries `\* MERGEFORMAT`.
- `locked` — update skips locked fields (Ctrl+F11 / Ctrl+Shift+F11). <!-- req:document-fields-0008 -->

In the document JSON a field is an inline atom node <!-- req:document-fields-0009 -->
`{ type: 'field', attrs: { instruction, result, locked } }`; in HTML it
round-trips as `<span data-field data-result data-locked>result</span>`.

## Engine (`packages/client/src/lib/document/fields.ts`) <!-- req:document-fields-0010 -->

- `FIELD_CATALOGUE` — every §11 field type with category <!-- req:document-fields-0011 -->
  (date-time, document-information, document-automation, equations,
  index-tables, links-references, mail-merge, numbering, user-information),
  a one-line description, its switches, and an honest status:
  `supported` (evaluates from context), `partial` (evaluates with a
  stated limit), `status-only` (result states why: OLE, DRM-style
  embedding, printer codes, external linked content).
- `parseFieldInstruction(text)` — name, positional arguments (quoted <!-- req:document-fields-0012 -->
  strings, nested `{ … }` kept whole), switches (`\#`, `\@`, `\*`,
  `\p`, `\h`, `\n`, `\r`, `\c`, `\s`, `\l`, `\w`, `\t`, `\!`, …).
  Junk-tolerant: unknown names parse and evaluate to a stated
  `Error! Unknown field` result instead of throwing.
- `evaluateField(instruction, context)` — pure. Context carries: <!-- req:document-fields-0013 -->
  `now` (ISO), document properties (author/title/subject/keywords/
  comments/filename/filePath/fileSize/template/lastSavedBy/revNum/
  createDate/saveDate/printDate/editMinutes), user (name/initials/
  address), counts (words/chars/pages/sections/sectionPages), `page`,
  `section`, bookmarks (`name → { text, page, paragraphNumber }`),
  variables (DOCVARIABLE), custom properties, merge record + record
  number, prompt answers (ASK/FILLIN), sequence counters (mutated copy
  returned for SEQ/LISTNUM/AUTONUM ordering), style-reference texts,
  note numbers, table values for FORMULA aggregates.
- Format switches: `\#` numeric picture (`#,##0.00`, `0%`, currency <!-- req:document-fields-0014 -->
  prefix, negative section after `;`), `\@` date-time picture
  (`yyyy MM dd MMMM dddd HH mm ss tt`), `\*` general format
  (CAPS, FirstCap, Upper, Lower, Roman/roman, Arabic, Alphabetic/
  alphabetic, Ordinal, CardText-ish digit words for small numbers,
  MergeFormat/CharFormat as preserve flags).
- FORMULA (`= …`): arithmetic with `+ - * / ^ % ( )`, comparisons, <!-- req:document-fields-0015 -->
  and `SUM/AVERAGE/COUNT/MIN/MAX/PRODUCT/ROUND/ABS/INT/MOD/SIGN`
  over literal numbers or context table values (`ABOVE/LEFT/BELOW/
  RIGHT` resolve from context). No `eval`.
- Document operations over doc JSON: `collectFields` (document order, <!-- req:document-fields-0016 -->
  with block index), `updateAllFields(doc, context)` (locked fields
  keep results; SEQ counters advance in order; SET writes bookmarks
  for later REF), `fieldNavigation` (next/previous index),
  `unlinkField` (result becomes plain text), `normalizeField`.
- `fieldTypst(field)` — Typst clause for export: PAGE/NUMPAGES use <!-- req:document-fields-0017 -->
  the page counter, everything else emits the escaped result text.

## Editor <!-- req:document-fields-0018 -->

- `FieldNode` inline atom (`field-extension.ts`): shaded result <!-- req:document-fields-0019 -->
  (always/never/when-selected via editor class), field-code view
  (Alt+F9) shows `{ INSTRUCTION }` instead of the result.
- Fields bar (`DocumentFieldsBar.tsx`, Insert → Field…): category + <!-- req:document-fields-0020 -->
  field picker (the Field dialog), instruction editor with live
  preview, insert, update all (F9), toggle codes (Alt+F9), shading
  select, lock/unlock/unlink, previous/next field (Shift+F11 / F11),
  update-before-print toggle stored with view settings.
- Keys in the editor: Ctrl+F9 inserts an empty field and opens the <!-- req:document-fields-0021 -->
  bar, F9 updates all fields, Alt+F9 toggles codes, F11/Shift+F11
  move between fields, Ctrl+F11 locks, Ctrl+Shift+F11 unlocks,
  Ctrl+Shift+F9 unlinks the selected field.

## Server (auto-MCP) <!-- req:document-fields-0022 -->

`document.fields.catalogue`, `document.fields.parse`, <!-- req:document-fields-0023 -->
`document.fields.evaluate`, `document.fields.update` (doc JSON in,
updated doc + per-field report out). Pure computation, bounded zod.

## Honest limits <!-- req:document-fields-0024 -->

- Content controls (structured document tags) live in <!-- req:document-fields-0025 -->
  `.agents/requirements/document-content-controls.md`; legacy form-field
  protection interplay is built and unit-tested, live-editor
  verification stays open (§11).
- EMBED/LINK/SHAPE/DATABASE/INCLUDETEXT/INCLUDEPICTURE/BARCODE/ <!-- req:document-fields-0026 -->
  DISPLAYBARCODE/MERGEBARCODE/PRIVATE/PRINT evaluate to a stated
  status result; no OLE, printer-code, or external-content execution.
- TOC/INDEX/TOA/BIBLIOGRAPHY fields insert their generated entries <!-- req:document-fields-0027 -->
  from context when supplied (References tab owns generation);
  RD/TA/TC/XE are hidden entry fields with empty results.
- ASK/FILLIN read prompt answers from context; the bar supplies <!-- req:document-fields-0028 -->
  defaults instead of modal prompts during update-all.
