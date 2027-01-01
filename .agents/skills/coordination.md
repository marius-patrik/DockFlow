---
title: Coordination
canonical: .agents/skills/coordination.md
self-maintaining: true
---

# Coordination

Move dispatched tracks live without collisions and without
redefining the work.

- Partition parallel tracks by files so their changes land without
  colliding; when two tracks need the same files, sequence them or
  send the structure back to the orchestrator to re-cut.
- Dispatch the next unit inside the confirmed structure when one
  finishes. Starting new work outside that structure is a maintainer
  decision, not coordination.
- Dispatch review of a finished unit to a different agent than the
  one that built it, with the owning issue, the diff and the
  evidence.
- Finished tracks land through the book merge
  ([book-merge](book-merge.md)), owned by the merge role;
  coordination sequences tracks into it and never lands work
  itself. Resolve conflicts by understanding both sides; never
  union-merge code.
- Keep PR state truthful against the ready definition in
  [branch-and-stack](branch-and-stack.md): draft until the
  contract, review and screenshots are complete, In Review
  only while truly ready.
- Report progress as it happens: what is running, what landed, what
  is blocked and on what. Activity is not progress; a track with no
  output is reported as unproven.
- A blocker, collision or dead premise goes back to the orchestrator
  with evidence so the structure can adapt. Stopping one wrong track
  never stops everything.
- Coordination follows the fix-the-root skill
  (`.agents/skills/fix-the-root.md`): the coordinator role
  moves dispatched tracks live and prevents collisions; it is
  not a layer compensating for a broken structure, and it
  holds no landing, scope or decision authority of its own.
- Capacity is stated in role terms only — how many tracks the
  measured machine headroom and landing rate sustain — never
  partitioned by named person.
