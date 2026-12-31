---
title: Orchestration
canonical: .agents/skills/orchestration.md
self-maintaining: true
---

# Orchestration

Decompose a confirmed task into bounded units and adapt the
structure as results return.

- Each unit is one closable deliverable with a brief: outcome,
  non-goals, owned and forbidden globs, contract, done criteria, a
  done-command and a stop rule. Never throw one agent at a vague
  task.
- Give parallel units exclusive write scopes, partitioned by files,
  so they can land without colliding. Order units by dependency;
  serialise only where a dependency forces it.
- Choose the agent and tool per unit for the work that unit actually
  is. Design the handoffs: what each unit hands to the next, and the
  verification gate each unit must pass. Review of a unit goes to a
  different agent than the one that built it.
- Treat the first structure as a hypothesis. When a track returns
  blocked, wrong or superseded, re-cut the units, reassign, change
  the gate or drop the approach, and say what changed and why.
- Dispatch only work the maintainer confirmed. A discussion leads to
  a proposed task first.
- Dispatch and skill/role design follow the fix-the-root rule in
  `.agents/AGENTS.md` (Binding rules): never add process layers,
  prose instructions or coordinator structure to compensate for
  structure that is wrong underneath.
