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
- Integrate in the agreed order, bottom-up through stacks. Resolve
  conflicts by understanding both sides; never union-merge code.
- Keep PR state truthful: draft while in progress, ready when ready
  for review.
- Report progress as it happens: what is running, what landed, what
  is blocked and on what. Activity is not progress; a track with no
  output is reported as unproven.
- A blocker, collision or dead premise goes back to the orchestrator
  with evidence so the structure can adapt. Stopping one wrong track
  never stops everything.
- Coordination follows the fix-the-root rule in `.agents/AGENTS.md`
  (Binding rules): a recurring collision or workaround is fixed in
  the structure, not compensated for with more process.
