---
title: UX phase 65 — form adoption wave 23
status: in progress
updated: 2026-12-28
---

# UX phase 65

Wave 23 adopts the shared form pattern in repository settings-more
(`src/components/github/settings-more.tsx`), the largest
silent-disabled surface untouched by open branches at claim time
(3 `disabled={…trim()}` submits):

- Add deploy key validates title + full public key on submit:
  visible labels, error summary + inline errors, focus first invalid,
  Enter submits, typing a valid value clears its error.
- Pages source validates branch the same way.
- Transfer ownership validates new owner the same way.
- Buttons disable only while their mutation is pending.
- Silent-disabled ratchet baseline 108 → 93 (99 measured at claim, 3 removed; dev wave landed meanwhile).

Positive tests: `tests/unit/deploy-key-form.test.ts` proves a deploy
key, Pages branch and transfer owner submit with valid values.
