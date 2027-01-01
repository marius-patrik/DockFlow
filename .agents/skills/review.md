---
title: Review
canonical: .agents/skills/review.md
self-maintaining: true
---

# Review

Check a finished change against its owning issue's acceptance and
give a verdict with reasons.

- Compare the diff with the acceptance criteria one by one. A
  criterion with no corresponding change or no proof is a finding,
  not an assumption.
- Check test quality: tests assert positive behaviour through the
  real API, a bug fix carries a regression test, and no test was
  weakened, skipped or pinned to implementation text to pass.
- When the change is UI, check the canonical screenshots at
  `.dev/screenshots/<surface-id>.png` (one per surface, replaced
  in place; rule and ordering against exact-head CI in
  `.agents/AGENTS.md` § Verification) against the acceptance
  and against what the maintainer has said the surface should
  look like. A screenshot caption or maintainer verdict
  outranks the reviewer's own reading. Screenshots reviewed is
  part of ready ([branch-and-stack](branch-and-stack.md)).
- Check the gates the change touched: mechanism where mechanical,
  judgement where semantic. A gate edited to make this change pass
  is a finding; gates are never edited to pass.
- Check configurability and performance where the change touches
  them: no new hardcoded appearance or behaviour values, no dead
  settings, no new unbounded or blocking work (see configurability
  and performance).
- State what was checked and what was not checked. Green CI, mocks
  and previews are evidence, not acceptance. A verdict with
  named residuals is not contract complete: the residuals are
  either fixed, split into remaining checklist rows on the
  owning issue with an Advances binding, or accepted by the
  maintainer as a decision — never silently carried into a
  ready PR or a closed issue.
- The verdict is recorded against the exact head reviewed. Fixes
  return to implementation; the reviewer does not edit the change.
