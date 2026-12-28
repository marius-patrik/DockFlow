---
title: UX phase 66 — form adoption wave 24
status: in progress
updated: 2026-12-28
---

# UX phase 66

Wave 24 adopts the shared form pattern in repository security
dependencies (`src/components/github/security-dependencies.tsx`),
the largest silent-disabled surface untouched by open branches at
claim time (3 `disabled={…trim()}` submits):

- Dependency review validates base + head refs on submit: visible
  labels, error summary + inline errors, focus first invalid,
  Enter submits, typing a valid value clears its error.
- Bypass-request approve/deny validates the review message the
  same way.
- Buttons disable only while their query/mutation is pending.
- Silent-disabled ratchet baseline 108 → 93 (96 measured at claim,
  3 removed).

Positive tests: `tests/unit/security-deps-form.test.ts` proves a
dependency review and a bypass review submit with valid values.
