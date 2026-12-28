# UX phase 59 — form-error adoption wave 17 (document symbols/equation)

Contract for the §18 Forms TODO remainder in
`.agents/notes/UX-IMPROVEMENTS.md`. Claim-checked 2026-12-28:
`VideoNetworkSection.tsx` (6), `image/CollaborationSection.tsx`
(5, wave 15) and `github/settings.tsx` (4, wave 16) are claimed;
next unclaimed file is `document/DocumentSymbolsBar.tsx` (4
silent-disabled submits, untouched by every open `agent/*` branch).

## Problem

Assign AutoCorrect and the equation actions (Save to gallery,
Convert to normal text, Insert) sat silently disabled while the
AutoCorrect sequence / equation source was blank, with no
explanation. Insert symbol was likewise disabled with no symbol
picked. Enter in the AutoCorrect field did nothing.

## Contract

- Visible associated labels + `RequiredMark`, `aria-required`,
  `aria-invalid` + `aria-describedby` to an inline error after a
  failed submit, `FormErrorSummary`, failed submit focuses the
  field (`focusFormField`), submit never disabled for blank input,
  typing a valid value clears the error live, shared
  `formFieldRequired`. No symbol picked explains via
  `document.symPickFirst` (EN/CS/SK).
- Field ids: `document-symbol-autocorrect`,
  `document-equation-source`. Enter and button share one submit
  path each.
- Silent-disabled count in this file: 4 → 0.
- No new dependencies or profile special cases. Client-only;
  hard-reload to see it.

## Verification

- `bun run preflight`; form-adoption/form-errors unit tests.
- Manual: Document → Insert → Symbols → Assign empty (explained,
  focus) → pick symbol, type sequence, Enter assigns; Equation →
  Insert/Save/Convert empty (explained, focus) → type → submits.
