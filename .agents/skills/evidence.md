---
title: Evidence
canonical: .agents/skills/evidence.md
self-maintaining: true
---

# Evidence

Every claim carries checkable proof. A claim without proof is
labelled as such, never presented as verified.

- Proof is something another agent or the maintainer can re-check:
  a file and line, a commit SHA, a command and its output, a CI run,
  a screenshot, or the live view. Quote the proof, do not summarise
  it away.
- Keep observed, proposed and guessed separate. Observed is what a
  command, file or live view showed. Proposed is a suggestion not
  yet approved. Guessed is an inference, labelled with what would
  confirm it.
- State what is not verified up front, and name skipped checks.
  Green CI, mocks and previews are not acceptance; UI is verified
  only when exercised in the live view, and the maintainer's live
  view is the ground truth for UI.
- Activity is not progress. A running track, a fresh timestamp or a
  long log proves nothing about the outcome; report the observed
  output or say progress is unproven.
- When a claim turns out wrong, name the error once, correct it with
  evidence, and continue.
