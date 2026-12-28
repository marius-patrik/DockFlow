---
title: UX phase 68 — form adoption wave 26
status: in progress
updated: 2026-12-28
---

# UX phase 68

Wave 26 adopts the shared form pattern in watch together
(`src/components/video/VideoWatchSection.tsx`), an unclaimed
silent-disabled surface at claim time (2 `disabled={…trim()}`
submits; larger files were already claimed by open branches):

- Join room and send chat validate on submit: visible labels with
  required marks, error summary + inline errors, focus first
  invalid, Enter submits, typing a valid value clears its error.
- Buttons disable only while their mutation is pending.
- Silent-disabled ratchet baseline 108 → 103 (103 measured on dev
  after this wave; other waves in flight shrink it further).

Positive tests: `tests/unit/video-watch-form.test.ts` proves each
form submits with valid values.
