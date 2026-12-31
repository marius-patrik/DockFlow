# Document requirements — macros / VBA status (§20) <!-- req:document-macros-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-macros-0002 -->
parity state and open clauses live in [document.md](document.md)
(§20 Macros). No profile special cases.

Form follows function. <!-- req:document-macros-0003 -->

## Model <!-- req:document-macros-0004 -->

Dockflow macros are **declarative allowlisted step lists**, never code. <!-- req:document-macros-0005 -->
Step kinds: `insert-text`, `replace-all`, `toggle-mark`,
`set-alignment`, `set-heading`, `insert-page-break`, `insert-field`.
Each maps to an ordinary editor command client-side and is equally
runnable server-side against the document model. No `eval`, no shell,
no client code execution; runs are capped at 500 steps and unknown
steps are rejected before execution (`packages/client/src/lib/document/macros.ts`).

## Word surface mapping <!-- req:document-macros-0006 -->

- Macro dialog: run, step into, edit (validated JSON steps), create, <!-- req:document-macros-0007 -->
  delete, Organizer copy/move between document/template/global stores.
- Record macro: name (Word naming rules), assign button/keyboard, <!-- req:document-macros-0008 -->
  store in, description; stop/pause/resume recording (paused steps
  dropped); relative-references toggle recorded on the macro.
- Security: the four Word Trust Center levels verbatim <!-- req:document-macros-0009 -->
  (disable-all / disable-with-notification + enable-content prompt /
  signed-only vs trusted publishers / enable-all), trusted documents,
  trusted locations, trusted publishers.
- Auto macros AutoExec/AutoNew/AutoOpen/AutoClose/AutoExit resolve by <!-- req:document-macros-0010 -->
  document event and obey the same security gate — never bypass.
- Document/application events catalogued (`DOCUMENT_EVENTS`); auto <!-- req:document-macros-0011 -->
  macro names are the supported handler binding.

## VBA / Office Scripts status (explicit non-support) <!-- req:document-macros-0012 -->

- **No VBA interpreter.** VBA is never executed. <!-- req:document-macros-0013 -->
- `.docm`/`.dotm`: VBA parts (`word/vbaProject.bin`, `vbaData.xml`, <!-- req:document-macros-0014 -->
  ActiveX, embeddings) are detected from the package listing and
  preserved verbatim on round-trip, with a user warning — never
  silently stripped. Macro-enabled content types are recognised.
- Office Scripts / web add-ins are not hosted; the automation surface <!-- req:document-macros-0015 -->
  is declarative macros plus the app MCP API.

## Verification <!-- req:document-macros-0016 -->

`.dev/tests/unit/document-macros.test.ts` (10 tests): naming, step <!-- req:document-macros-0017 -->
allowlist rejection of code steps, recorder pause/resume/relative,
organizer, all security levels + trust overrides, run order/error/cap,
step-into, auto macros, .docm part preservation, persistence junk
tolerance.
