# Task brief template

Copy per dispatched agent task. A brief is complete when an agent with
fresh context can execute and prove done without asking — or knows
exactly when to stop and ask. See `.agents/requirements/autonomy.md`.
The rules a brief references are defined once in their skills
(issue-planning, branch-and-stack, book-merge, reconcile-issues,
decision-asking); a brief names them, it does not restate them.

```markdown
# Task: <one-line outcome>

- Owning issue: #<n> (Advances or Closes, with the completed-vs-
  remaining checklist this task will satisfy)
- Branch / worktree: agent/<slug> (one branch, one task; base `dev`,
  or draft off agent/<parent> if it depends on unfinished work —
  no ready PR based on it, collapses into the book when finished)
- Risk tier: <0|1|2|3> (bun .dev/scripts/risk-tier.ts; review depth,
  decision protocol in .agents/skills/decision-asking.md)
- Spec: <.agents/requirements/… + requirement ids, owning issue plan>
- Depends on / blocked by: <issue/PR ids, or none; a pending
  maintainer decision is a Draft decision issue, named here>

## Outcome
<What exists when done, in user-visible terms. Non-goals listed too.>

## Ownership
- Owned globs (may edit): <packages/client/src/panels/X/**, packages/server/src/x.ts, …>
- Forbidden (never edit): gates/CI/frozen tests, <others>
- Shared files (edit minimally, expect serial integration): <layout.ts…>

## Contract
<Types/APIs/persistence/migration agreed before code; requirements
rows written or updated in the same change.>

## Done when
- [ ] <observable behaviour 1> — proven by <test/smoke/screenshot>
- [ ] <observable behaviour 2> — proven by <…>
- [ ] Owning issue checklist and requirements updated same-change;
      remaining rows named, none silently dropped
- [ ] UI change: canonical screenshots at
      `.dev/screenshots/<surface-id>.png` current and reviewed,
      or named not verified live
- [ ] Everything configurable via general mechanisms; Agent and
      Preferences/Appearance naming; no profile/person special cases
- [ ] Atomic commit(s), only owned files staged, pushed

## Done-command
<exact command, heavy ones via heavy-gate, e.g.
 bun .dev/scripts/heavy-gate.ts -- bun run typecheck
 bun test ./.dev/tests/unit/<x>.test.ts && bun .dev/scripts/<x>-smoke.ts>

## Scope & stop rule
- Scope: this task only, inside the owned globs; related findings
  are reported, not absorbed. Checkpoint commit + report at 30–45m.
- Pre-push: `bun run preflight -- --push` green (biome/rules/targeted tests/conflict forecast).
- Landing: finished work lands through its own PR to `dev` or the
  book merge (.agents/skills/book-merge.md); ready is defined in
  .agents/skills/branch-and-stack.md. Opening a PR is not done.
- Stop and report when: spec/code conflict, a maintainer decision
  is needed (one at a time, context first, Draft decision issue —
  .agents/skills/decision-asking.md), budget exhausted, gate failure
  you cannot fix without editing a gate/test you don't own.
- Never: weaken tests, edit frozen acceptance, hand-edit
  lockfile/generated, restart services unless brief says so.

## Evidence bundle (on completion)
Diff stat · tests run + results · canonical screenshot paths if
visual · checklist rows completed vs remaining · caveats/residuals ·
restart/reload needed?
```
