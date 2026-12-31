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

Ask the user for every maintainer decision:

- State the one decision in plain words first.
- Elaborate each option in full detail: what it means, what it
  costs, what it forecloses, and what happens if nothing is chosen.
- Explain clearly enough that the maintainer can decide from the
  explanation alone, without having to extract the mechanism.
- Give a recommendation and the reason for it.
- Wait for the answer. A discussion is not a task and an unanswered
  question is not approval; dispatch only after the maintainer
  confirms.
- Record the decision where it belongs: the owning issue, and an ADR
  in `.agents/decisions/` when it is an architecture decision.

Do not ask about execution the confirmed task already settles, and do
not present an already-decided thing as a fresh choice.
