---
title: UX phase 67 — form adoption wave 25
status: in progress
updated: 2026-12-28
---

# UX phase 67

Wave 25 adopts the shared form pattern in issue relationships
(`src/components/github/issue-relations.tsx`), the largest
silent-disabled surface untouched by open branches at claim time
(3 `disabled={…trim()}` submits):

- Add existing sub-issue, create sub-issue, and transfer issue
  validate on submit: visible labels with required marks, error
  summary + inline errors, focus first invalid, Enter submits,
  typing a valid value clears its error.
- Buttons disable only while their mutation is pending.
- Silent-disabled ratchet baseline 108 → 102 (105 after this wave, 3 already removed on dev).

Positive tests: `tests/unit/issue-relations-form.test.ts` proves
each form submits with valid values.
