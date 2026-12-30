# Document requirements — macros / VBA status (§20)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§20 Macros). No profile special cases.

Form follows function.

## Model

Dockflow macros are **declarative allowlisted step lists**, never code.
Step kinds: `insert-text`, `replace-all`, `toggle-mark`,
`set-alignment`, `set-heading`, `insert-page-break`, `insert-field`.
Each maps to an ordinary editor command client-side and is equally
runnable server-side against the document model. No `eval`, no shell,
no client code execution; runs are capped at 500 steps and unknown
steps are rejected before execution (`packages/client/src/lib/document/macros.ts`).

## Word surface mapping

- Macro dialog: run, step into, edit (validated JSON steps), create,
  delete, Organizer copy/move between document/template/global stores.
- Record macro: name (Word naming rules), assign button/keyboard,
  store in, description; stop/pause/resume recording (paused steps
  dropped); relative-references toggle recorded on the macro.
- Security: the four Word Trust Center levels verbatim
  (disable-all / disable-with-notification + enable-content prompt /
  signed-only vs trusted publishers / enable-all), trusted documents,
  trusted locations, trusted publishers.
- Auto macros AutoExec/AutoNew/AutoOpen/AutoClose/AutoExit resolve by
  document event and obey the same security gate — never bypass.
- Document/application events catalogued (`DOCUMENT_EVENTS`); auto
  macro names are the supported handler binding.

## VBA / Office Scripts status (explicit non-support)

- **No VBA interpreter.** VBA is never executed.
- `.docm`/`.dotm`: VBA parts (`word/vbaProject.bin`, `vbaData.xml`,
  ActiveX, embeddings) are detected from the package listing and
  preserved verbatim on round-trip, with a user warning — never
  silently stripped. Macro-enabled content types are recognised.
- Office Scripts / web add-ins are not hosted; the automation surface
  is declarative macros plus the app MCP API.

## Verification

`.dev/tests/unit/document-macros.test.ts` (10 tests): naming, step
allowlist rejection of code steps, recorder pause/resume/relative,
organizer, all security levels + trust overrides, run order/error/cap,
step-into, auto macros, .docm part preservation, persistence junk
tolerance.
