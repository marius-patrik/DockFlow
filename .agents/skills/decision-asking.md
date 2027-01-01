---
title: Decision asking
canonical: .agents/skills/decision-asking.md
self-maintaining: true
---

# Decision asking

A maintainer decision is a choice where different options lead to
materially different outcomes the maintainer would care about, and
the confirmed task does not already settle it. Everything else is
execution and is done without asking.

## Protocol

- One decision at a time. Bring only decisions that are ready:
  the options are known, each is elaborated, and the maintainer
  can decide now. Waiting or sequenced decisions stay silent
  until their turn; they are never brought early as a list.
- Context first, dialog second. Report the situation, the
  evidence and the options in full sentences before asking;
  the question itself then names the one decision, each option
  in plain words, what it costs and forecloses, what happens
  if nothing is chosen, and a recommendation with its reason.
  A bare dialog with no visible context is not asking properly.
- Wait for the answer. A discussion is not a task and an
  unanswered question is not approval; dispatch only after the
  maintainer confirms.
- Do not ask about execution the confirmed task already
  settles, and do not present an already-decided thing as a
  fresh choice.

## Human-decision issues

A maintainer decision that blocks work gets a human-decision
issue from `.github/ISSUE_TEMPLATE/decision.yml`, labelled
`decision`, at project status **Draft** (derivation and
precedence in [reconcile-issues](reconcile-issues.md)). The
issue holds the context, the elaborated options and the
recommendation, and links the owning issue it blocks. When the
maintainer decides, record the decision in that issue and in
the owning issue — plus an ADR in `.agents/decisions/` when it
is an architecture or governance decision — then close the
decision issue or convert it to the task it unblocks, and
re-derive status. Draft clears only by the decision being
recorded, never by work starting around it.

## What is and is not a maintainer decision

Every human gate maps onto the definition above; there are no
separate gates beside it.

- Risk tiers (`.agents/AGENTS.md` § Autonomy & gates) set
  review depth and evidence, not a separate approval: a tier
  2 or 3 change needs the deeper review recorded, and a
  maintainer decision only where its options lead to
  materially different outcomes.
- A dependency choice is a maintainer decision when it meets
  the definition; it is proposed with trade-offs, never picked
  unilaterally. Inherent dependencies of an explicitly
  confirmed install are execution, flagged not asked.
- A plan is approval-gated only where the maintainer reserved
  the decision or the plan itself contains an outcome choice;
  otherwise a confirmed task proceeds on its plan without a
  separate plan-approval gate.
- External contributions merge only with the maintainer's
  approval (see [branch-and-stack](branch-and-stack.md)).
