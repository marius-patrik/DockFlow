# UX phase 61 — form-error adoption wave 19 (document editing)

Contract for the §18 Forms TODO remainder in
`.agents/notes/UX-IMPROVEMENTS.md`. Claim-checked 2026-12-28:
`VideoNetworkSection.tsx` (6), `image/CollaborationSection.tsx`
(5, wave 15), `github/settings.tsx` (4, wave 16),
`document/DocumentSymbolsBar.tsx` (4, wave 17) and
`music/music-playlist-io-view.tsx` (3, wave 18) are claimed;
next unclaimed file is `document/DocumentEditingBar.tsx` (3
silent-disabled submits, untouched by every open PR branch).

## Problem

Add exception, add replacement and Save AutoText selection sat
silently disabled while their inputs were blank (AutoText also
while the selection was empty), with placeholder/aria-label-only
inputs and no explanation. Enter did nothing.

## Contract

- Visible associated labels + `RequiredMark`, `aria-required`,
  `aria-invalid` + `aria-describedby` to an inline error after a
  failed submit, `FormErrorSummary`, failed submit focuses the
  field (`focusFormField`), submit never disabled for blank input,
  typing a valid value clears the error live, shared
  `formFieldRequired`. Empty AutoText selection explains via
  `document.autoTextSelectFirst` (EN/CS/SK).
- Field ids: `document-exception`, `document-replace-from`,
  `document-replace-with`, `document-autotext-name`. Enter and
  each button share one submit path.
- Validation is the pure `documentEditingFormErrors` in
  `src/lib/document/`, unit-tested for the errors each form
  produces and the valid values that clear them.
- Silent-disabled count in this file: 3 → 0.
- No new dependencies or profile special cases. Client-only;
  hard-reload to see it.

## Verification

- `bun run preflight`; document-editing-form-errors and
  form-errors unit tests.
- Manual: Document → Editing → Add exception empty (explained,
  focus) → type `Dr.` → adds; replacement empty sides explained
  in order → fill → adds; Save selection with blank name / empty
  selection explained → select text, name it, Enter saves.
