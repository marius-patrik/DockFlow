# Document requirements — file formats & round-trip fidelity (§22)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§22 File formats). No profile special cases.

Form follows function.

## Model

One registry (`packages/client/src/lib/document/file-formats.ts`) is the truth for every
format Word opens/saves: extensions, MIME, honest read/write status
(full / partial / none), the real engine behind it (pandoc / Typst /
native / none), macro/template/binary flags and a status note. The
Formats bar (View menu) renders the registry verbatim — documented gaps
(.doc legacy binary, .mhtml, .xps, .wpd, .wps) are shown as gaps, never
faked as support. Conversion itself stays server-side
(`packages/server/src/document-tools.ts`: pandoc docx/odt/html/md/tex/typ/txt,
Typst PDF compile).

- **Content sniffing beats the file name**: magic bytes (%PDF, OLE,
  `{\rtf`) and, inside the zip family, the main-part content type split
  .docx/.docm/.dotx/.dotm/.odt/.xps — a macro document renamed .docx is
  still macro-enabled, so the §20 security gate cannot be dodged by
  renaming. Extension/content mismatch is surfaced on open.
- **Compatibility checker** (Word: File > Info > Check Compatibility):
  the document is scanned for fidelity features (styles, numbering,
  fields, track changes, comments, sections, embedded objects,
  pictures, shapes, tables, equations, footnotes, citations, content
  controls, bookmarks, properties, fonts, pagination, formatting,
  compat options, proofing, watermarks, mail merge, protection,
  signatures, macros); each writable target maps every feature to
  preserved / flattened / dropped. Dropped = loss, needs confirmation
  before save; flattened = warning. Fidelity score 0-100 over features
  actually present.
- **Plain text encodings**: BOM + NUL-pattern + UTF-8 validity detection;
  decode/encode UTF-8, UTF-16LE/BE (BOM), Windows-1252 with smart-
  punctuation round-trip and `?` for unrepresentable characters (Word
  behaviour).
- **Save-as plan**: target filename/MIME, compatibility report, and a
  blocked reason for unwritable targets — the save dialog consumes this
  instead of re-deriving rules.
- **Clipboard formats**: paste-special preference OOXML > RTF > HTML >
  image > plain.
- **Image compression**: DPI targets 96/150/220/330, shrink-only sizing.

## Status / gaps

- .docx/.odt/.html/.tex via pandoc (partial fidelity — the round-trip
  matrix in the checker is the honest per-feature statement; XML-level
  round-trip diff harness is §24).
- .docm/.dotx/.dotm read partial; macro-preserving write and template
  attach/update-styles pending (never strip VBA silently, §20).
- .rtf write via pandoc; RTF read is a documented gap (pandoc cannot).
- .pdf export via Typst; tagged PDF/bookmarks/forms + reflow import
  partial.
- .doc/.mhtml/.xps/.wpd/.wps: documented gaps, no reader/writer.
- Encoding dialog + save-as confirmation wiring into the file dialogs
  consume `planSaveAs`/`decodeText` next; engine + checker are live in
  the Formats bar now.

Unit tests: `.dev/tests/unit/document-file-formats.test.ts`.
