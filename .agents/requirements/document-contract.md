# Document contract <!-- req:document-contract-0001 -->

The Document family contract, converted from the Document parity <!-- req:document-contract-0002 -->
programme (issue #284) and the module contracts beside this file.
The parity checklist `document.md` carries clause state: a checked
box is implemented and verified, an open box names what remains.
This file is the umbrella contract the checklist and modules derive
from; it does not restate counts.

## Surfaces <!-- req:document-contract-0003 -->

- Commands: every `document.*` command in `commands-inventory.md` <!-- req:document-contract-0004 -->
  runs its labelled behaviour from the ribbon, menus, palette, and
  its binding; native and browser-reserved bindings are named in
  `document-keyboard-shortcuts.md`.
- Settings: every key in the Document section of <!-- req:document-contract-0005 -->
  `settings-inventory.md` renders, persists per account, and changes
  the behaviour its description names.
- API: every `document.*` procedure in `trpc-inventory.md` exists <!-- req:document-contract-0006 -->
  with its type, is scoped to the owning account/workspace, and is
  projected to MCP with the same permissions and confirmation gates
  as the human path.
- Files: DOCX is the round-trip format of record; import/export <!-- req:document-contract-0007 -->
  fidelity, formats, and refusal behaviour live in
  `document-file-formats.md`.

## Module contracts <!-- req:document-contract-0008 -->

Each module below carries its implemented contract in the matching <!-- req:document-contract-0009 -->
file, indexed in `README.md`; this list enumerates every
`document-*.md` module beside this file, gate-tested against the
directory so a module can neither appear nor vanish unlisted. A
module contract and the checklist agree: behaviour the contract
states as implemented has its checklist clauses checked, and every
open clause names its remainder in the checklist, never only in an
issue.

- [Accessibility](document-accessibility.md) <!-- req:document-contract-0013 -->
- [Arrange](document-arrange.md) <!-- req:document-contract-0014 -->
- [Charts](document-charts.md) <!-- req:document-contract-0015 -->
- [Code merge](document-code-merge.md) <!-- req:document-contract-0016 -->
- [Collaboration](document-collaboration.md) <!-- req:document-contract-0017 -->
- [Content controls](document-content-controls.md) <!-- req:document-contract-0018 -->
- [Design](document-design.md) <!-- req:document-contract-0019 -->
- [Dictate editor](document-dictate-editor.md) <!-- req:document-contract-0020 -->
- [Draw](document-draw.md) <!-- req:document-contract-0021 -->
- [Equations](document-equations.md) <!-- req:document-contract-0022 -->
- [Fields](document-fields.md) <!-- req:document-contract-0023 -->
- [File formats](document-file-formats.md) <!-- req:document-contract-0024 -->
- [Header/footer](document-header-footer.md) <!-- req:document-contract-0025 -->
- [Insert pages](document-insert-pages.md) <!-- req:document-contract-0026 -->
- [Insert pictures](document-insert-pictures.md) <!-- req:document-contract-0027 -->
- [Insert tables](document-insert-tables.md) <!-- req:document-contract-0028 -->
- [Insert text](document-insert-text.md) <!-- req:document-contract-0029 -->
- [Keyboard shortcuts](document-keyboard-shortcuts.md) <!-- req:document-contract-0030 -->
- [Layout](document-layout.md) <!-- req:document-contract-0031 -->
- [Links](document-links.md) <!-- req:document-contract-0032 -->
- [Lists](document-lists.md) <!-- req:document-contract-0033 -->
- [Macros](document-macros.md) <!-- req:document-contract-0034 -->
- [Mailings](document-mailings.md) <!-- req:document-contract-0035 -->
- [Printing](document-printing.md) <!-- req:document-contract-0036 -->
- [References](document-references.md) <!-- req:document-contract-0037 -->
- [Review](document-review.md) <!-- req:document-contract-0038 -->
- [Sections](document-sections.md) <!-- req:document-contract-0039 -->
- [Shapes/icons](document-shapes-icons.md) <!-- req:document-contract-0040 -->
- [SmartArt](document-smartart.md) <!-- req:document-contract-0041 -->
- [Style sets](document-style-sets.md) <!-- req:document-contract-0042 -->
- [Symbols](document-symbols.md) <!-- req:document-contract-0043 -->
- [Tables](document-tables.md) <!-- req:document-contract-0044 -->
- [View](document-view.md) <!-- req:document-contract-0045 -->

Every checklist section has exactly one contract home: File/Backstage, <!-- req:document-contract-0012 -->
Home, the core editing engine, and verification are carried by
`document.md` itself under the surfaces above; Insert maps to the
insert, links, header/footer, and symbols modules; Draw, Design,
Layout, References, Mailings, Review, and View map to their named
modules (Design with style sets, Layout with arrange and sections);
and fields, sections, style sets, tables, lists, equations,
accessibility, printing, keyboard shortcuts, macros, collaboration,
and file formats map to the matching `document-*.md` module. Charts,
code merge, content controls, dictate, shapes/icons, and SmartArt
carry the insert- and review-adjacent clauses their names state. No
Document clause lives only in a programme issue.

## Programme remainder <!-- req:document-contract-0010 -->

Open Document programme work has a row in `live-work.md` per issue <!-- req:document-contract-0011 -->
and its clauses in `document.md`. The programme issue itself is
sequencing only; no contract clause lives solely in the issue. A
clause is done when it is implemented in the client and server,
exercised end to end, and its checklist box flips in the same
change.
