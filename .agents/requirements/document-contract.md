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

Accessibility, arrange, charts, code merge, collaboration, content <!-- req:document-contract-0009 -->
controls, design, dictate, draw, equations, fields, file formats,
header/footer, insert pages/pictures/tables/text, keyboard
shortcuts, layout, links, lists, macros, mailings, printing,
references, review, sections, shapes/icons, SmartArt, style sets,
symbols, tables, and view each carry their implemented contract in
the matching `document-*.md` file, indexed in `README.md`. A module
contract and the checklist agree: behaviour the contract states as
implemented has its checklist clauses checked, and every open clause
names its remainder in the checklist, never only in an issue.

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
