---
title: Skills
canonical: .agents/skills/README.md
self-maintaining: true
---

# Skills

A skill says how a job is done. A role in `.agents/agents/` says
what the job is and references the skills it uses. One skill per
file, how only: no role boundaries, no task state, no personal
facts.

| Skill | How |
|---|---|
| [issue-planning](issue-planning.md) | write and bind the owning issue |
| [decision-asking](decision-asking.md) | ask the user for maintainer decisions |
| [interpretation](interpretation.md) | state how an instruction is interpreted |
| [record-requests](record-requests.md) | record maintainer requests verbatim |
| [orchestration](orchestration.md) | decompose and adapt the work structure |
| [branch-and-stack](branch-and-stack.md) | branch, commit and stack shape |
| [coordination](coordination.md) | move dispatched tracks without collisions |
| [implementation](implementation.md) | build a unit against its contract |
| [configurability](configurability.md) | shared tokens and settings, nothing hardcoded |
| [performance](performance.md) | design performance into the architecture |
| [review](review.md) | check a change against its acceptance |
| [evidence](evidence.md) | make claims checkable |
| [audit](audit.md) | compare records with reality |
| [alignment](alignment.md) | repair records to match reality |
| [memory-hygiene](memory-hygiene.md) | one canonical source, dedupe, provenance |
| [canonical-definition](canonical-definition.md) | define once, derive everything else |
| [fix-the-root](fix-the-root.md) | do not compensate, fix the root |
