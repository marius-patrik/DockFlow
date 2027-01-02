---
title: Implementation
canonical: .agents/skills/implementation.md
self-maintaining: true
---

# Implementation

Build one bounded unit against its contract and prove it done.

- Read the brief, the owning issue and the requirements before
  writing code. If spec and code conflict, stop and report instead
  of choosing silently.
- Build the final architecture directly; do not build a throwaway
  interim that will be replaced.
- Update requirements and docs in the same change when behaviour
  changes, and keep the owning issue's progress accurate.
- Verify before reporting done: run the unit's done-command, the
  targeted tests for the touched area, and preflight before pushing.
  For UI changes, check the canonical screenshots at
  `.dev/screenshots/<surface-id>.png` before the PR can be
  ready (rule in `.agents/AGENTS.md` § Verification; ready in
  [branch-and-stack](branch-and-stack.md)).
- A dead-code finding is evidence something is unused, not an
  instruction to delete it. Remove something simply only when the
  requirements, the owning issue, and the code together clearly
  show it was replaced or never intended. Where that is not clear,
  especially for tooling, quality gates, or a possible intended
  feature, ask the maintainer rather than deleting, because the
  alternative may be wiring it up properly. An unused
  mutation-testing dependency may be an intended gate that was
  never wired.
- Never weaken a test, edit frozen acceptance, hand-edit generated
  files or lockfiles, or edit a gate to make the change pass. A
  failing gate is information: fix the change, or report why the
  gate is wrong as a maintainer decision.
- Report evidence, caveats and residuals with the result (see
  evidence). Name what was not verified as not verified.
- Build against the canonical-definition skill
  (`.agents/skills/canonical-definition.md`).
