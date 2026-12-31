# Document requirements — file formats & round-trip fidelity (§22) <!-- req:document-file-formats-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-file-formats-0002 -->
parity state and open clauses live in [document.md](document.md)
(§22 File formats). No profile special cases.

Form follows function. <!-- req:document-file-formats-0003 -->

## Model <!-- req:document-file-formats-0004 -->

One registry (`packages/client/src/lib/document/file-formats.ts`) is the truth for every <!-- req:document-file-formats-0005 -->
format Word opens/saves: extensions, MIME, honest read/write status
(full / partial / none), the real engine behind it (pandoc / Typst /
native / none), macro/template/binary flags and a status note. The
Formats bar (View menu) renders the registry verbatim — documented gaps
(.doc legacy binary, .mhtml, .xps, .wpd, .wps) are shown as gaps, never
faked as support. Conversion itself stays server-side
(`packages/server/src/document-tools.ts`: pandoc docx/odt/html/md/tex/typ/txt,
Typst PDF compile).

- **Content sniffing beats the file name**: magic bytes (%PDF, OLE, <!-- req:document-file-formats-0006 -->
  `{\rtf`) and, inside the zip family, the main-part content type split
  .docx/.docm/.dotx/.dotm/.odt/.xps — a macro document renamed .docx is
  still macro-enabled, so the §20 security gate cannot be dodged by
  renaming. Extension/content mismatch is surfaced on open.
- **Compatibility checker** (Word: File > Info > Check Compatibility): <!-- req:document-file-formats-0007 -->
  the document is scanned for fidelity features (styles, numbering,
  fields, track changes, comments, sections, embedded objects,
  pictures, shapes, tables, equations, footnotes, citations, content
  controls, bookmarks, properties, fonts, pagination, formatting,
  compat options, proofing, watermarks, mail merge, protection,
  signatures, macros); each writable target maps every feature to
  preserved / flattened / dropped. Dropped = loss, needs confirmation
  before save; flattened = warning. Fidelity score 0-100 over features
  actually present.
- **Plain text encodings**: BOM + NUL-pattern + UTF-8 validity detection; <!-- req:document-file-formats-0008 -->
  decode/encode UTF-8, UTF-16LE/BE (BOM), Windows-1252 with smart-
  punctuation round-trip and `?` for unrepresentable characters (Word
  behaviour).
- **Save-as plan**: target filename/MIME, compatibility report, and a <!-- req:document-file-formats-0009 -->
  blocked reason for unwritable targets — the save dialog consumes this
  instead of re-deriving rules.
- **Clipboard formats**: paste-special preference OOXML > RTF > HTML > <!-- req:document-file-formats-0010 -->
  image > plain.
- **Image compression**: DPI targets 96/150/220/330, shrink-only sizing. <!-- req:document-file-formats-0011 -->

## Status / gaps <!-- req:document-file-formats-0012 -->

- .docx/.odt/.html/.tex via pandoc (partial fidelity — the round-trip <!-- req:document-file-formats-0013 -->
  matrix in the checker is the honest per-feature statement; XML-level
  round-trip diff harness is §24).
- .docm/.dotx/.dotm read partial; macro-preserving write and template <!-- req:document-file-formats-0014 -->
  attach/update-styles pending (never strip VBA silently, §20).
- .rtf write via pandoc; RTF read is a documented gap (pandoc cannot). <!-- req:document-file-formats-0015 -->
- .pdf export via Typst; tagged PDF/bookmarks/forms + reflow import <!-- req:document-file-formats-0016 -->
  partial.
- .doc/.mhtml/.xps/.wpd/.wps: documented gaps, no reader/writer. <!-- req:document-file-formats-0017 -->
- Encoding dialog + save-as confirmation wiring into the file dialogs <!-- req:document-file-formats-0018 -->
  consume `planSaveAs`/`decodeText` next; engine + checker are live in
  the Formats bar now.

Unit tests: `.dev/tests/unit/document-file-formats.test.ts`. <!-- req:document-file-formats-0019 -->
