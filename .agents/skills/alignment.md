---
title: Alignment
canonical: .agents/skills/alignment.md
self-maintaining: true
---

# Alignment

Repair records so they match reality, from audit findings or a
directly observed difference.

- For each difference, establish reality from evidence first, then
  rewrite the record to state it. Replace stale lines rather than
  appending corrections below them; the record reads as current
  truth, with provenance where the history matters.
- One canonical source per fact. Where the same fact is stated in
  several places, keep the canonical statement and make the others
  point at it, or remove the copies.
- Issues end up holding the full plan, acceptance and accurate
  progress; PR bodies bind their owning issue and state progress
  truthfully against the ready definition in
  [branch-and-stack](branch-and-stack.md).
- Contradictions between records are resolved from evidence or
  flagged for a maintainer decision, never merged away silently.
  Superseded material is marked with provenance, not quietly
  rewritten as if it had always said the new thing.
- Alignment changes records, not code or behaviour. A record that is
  right about what should exist while reality differs is a finding
  for implementation, not a record to rewrite.
- Hand repaired records back to audit for re-checking.
