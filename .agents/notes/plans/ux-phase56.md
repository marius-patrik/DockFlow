# UX phase 56 — form-error adoption wave 14 (CAD viewport named view, selection set, rename node)

Contract for the §18 Forms P0 remainder in
`.agents/notes/requirements/ux.md` ("Remaining: the long tail of
smaller forms"), after waves 12+13 (phases 54+55, PR #484).
Measured on dev 2026-12-28: 115 `disabled={…trim()…}` submits in
`packages/client/src/**/*.tsx`. This wave touches
`packages/client/src/components/cad/ViewportSection.tsx`, verified untouched by
open PRs into `dev`.

## Problem

- Named view, selection set and rename-node inputs are
  placeholder/aria-label-only; Save/Apply sit silently disabled
  while blank, and selection set / rename also while nothing is
  selected, with no explanation. Enter does nothing.
- The section references `cadViewport` i18n keys that exist in no
  locale (`renameNode`, `applyRename`, `browserTree`,
  `commandSearch`, `explodeFactor`, `hide`, `isolateNode`,
  `suppress`, `unsuppress`, close-design prompts,
  `undercutReadout`), so those labels render as raw keys.

## Contract

- Each form: visible associated label + `RequiredMark`,
  `aria-required`, `aria-invalid` + `aria-describedby` to an
  inline error after a failed submit, `FormErrorSummary`, failed
  submit focuses the first invalid field (`focusFormField`),
  submit never disabled for invalid input or missing selection,
  typing a valid value clears the error live, submitted state
  resets on success. Shared `formFieldRequired` message.
- Selection set / rename with nothing selected explain
  `cadViewport.selectFeatureFirst` in the summary + inline,
  after the name error in field order.
- Field ids: `cad-viewport-view-name`, `cad-viewport-set-name`,
  `cad-viewport-rename-node`. Enter and button share one submit
  path each.
- Missing `cadViewport` keys added to EN/CS/SK together
  (i18n parity gate), including `selectFeatureFirst`.
- No new dependencies, settings or profile special cases.
  Client-only; hard-reload to see it.

## Verification

- Wiring pins in `.dev/tests/unit/form-adoption.test.ts`.
- `bun run preflight`; form-adoption + i18n-parity unit tests.
- Manual: CAD → Viewport → Save view empty (explained, focus) →
  type → saves. Save set / Apply rename empty and with nothing
  selected (both explained in order) → select + type → works.
