---
title: UX phase 64 — form adoption wave 22
status: in progress
updated: 2026-12-28
---

# UX phase 64

Wave 22 adopts the shared form pattern in the pull-request review panel
(`src/components/github/thread-detail/part-02.tsx`), the largest
silent-disabled surface untouched by open branches at claim time
(3 `disabled={…trim()}` submits):

- Comment / request-changes / submit-pending validate the review summary
  on submit: error summary + inline error, focus moves to the summary,
  typing a summary clears the error. Approve submits with no summary.
- Request-review validates reviewers the same way; Enter submits.
- Buttons disable only while their mutation is pending.
- Silent-disabled ratchet baseline 108 → 104 (107 measured, 3 removed).

Positive tests: `tests/unit/review-submission.test.ts` proves approve
submits empty and comment/request-changes submit with a summary.
