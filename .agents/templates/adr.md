# ADR template

Copy to `.agents/decisions/<next-number>-<slug>.md` in the same
change as the decision. Status vocabulary and the
amendment-vs-supersede rule are in `.agents/decisions/README.md`;
the index is generated (`bun run docs:index`), never hand-edited.

```markdown
# ADR-<nnnn>: <decision in one line>

- Status: Proposed | Accepted <date> | Superseded by ADR-<nnnn> (<date>)
- Decided by: <maintainer | agent under confirmed task>
- Issue: #<owning or decision issue>

## Context
<The forces, constraints and evidence, stated so the decision can
be re-derived without the conversation that produced it.>

## Decision
<What was decided, in positive terms: what the system now does.>

## Alternatives
<Each option considered, what it would have cost and foreclosed,
and why it was not chosen.>

## Consequences
<What this binds, what it makes easy or hard, and what would
trigger revisiting it.>

## Amendment (<date>)
<Only for an amendment: what changed, why, and which parts of the
original decision still stand. A change that replaces the
decision's premise is a superseding ADR, not an amendment.>
```
