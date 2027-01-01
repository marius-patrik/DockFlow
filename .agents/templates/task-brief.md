# Task brief template

Copy per dispatched agent task. A brief is complete when an agent with
fresh context can execute and prove done without asking — or knows
exactly when to stop and ask. See `.agents/requirements/autonomy.md`.

```markdown
# Task: <one-line outcome>

- Id / slot / branch: <id> / slot <n> / agent/slot-<n>-<slug>
- Risk tier: <0|1|2|3> (bun .dev/scripts/risk-tier.ts)
- Spec/plan: <.agents/requirements/… or parity section + requirement ids>
- Depends on / blocked by: <ids, or none>
- Stack: <independent (base dev) | stacked on agent/<parent> via
  dispatch --stack-on — PR bases on the parent, lands bottom-up
  after it, retargeted to dev on parent merge. Default whenever
  the task needs unlanded work; follow-ups stack on this branch>

## Outcome
<What exists when done, in user-visible terms. Non-goals listed too.>

## Ownership
- Owned globs (may edit): <packages/client/src/panels/X/**, packages/server/src/x.ts, …>
- Forbidden (never edit): gates/CI/frozen tests, <others>
- Shared files (edit minimally, expect serial integration): <layout.ts…>

## Contract
<Types/APIs/persistence/migration agreed before code; or "see plan §n".>

## Done when
- [ ] <observable behaviour 1> — proven by <test/smoke/screenshot>
- [ ] <observable behaviour 2> — proven by <…>
- [ ] Docs updated same-change (PLAN row, parity boxes only when
      verified; positive-only current facts/next actions)
- [ ] Everything configurable via general mechanisms; Agent and
      Preferences/Appearance naming; no profile/person special cases
- [ ] Atomic commit(s), only owned files staged

## Done-command
<exact command, heavy ones via heavy-gate, e.g.
 bun .dev/scripts/heavy-gate.ts -- bun run typecheck
 bun test ./.dev/tests/unit/<x>.test.ts && bun .dev/scripts/<x>-smoke.ts>

## Scope & stop rule
- Branch: Related things belong on the same branch: a branch is one related change with atomic commits on it, merged when done — not a branch per row, theme, checkbox or micro-slice. Related commits go on the same branch because they are related, full stop; branch count is merge debt. Follow-up commits for the same related change stack on its branch.
- Scope: one closable unit from the frozen batch; checkpoint commit + report at 30–45m (`bun run efficiency checkpoint --branch <branch>`); claim outside PLAN before coding, slices never edit PLAN.
- Pre-push: `bun run preflight -- --push` green (biome/rules/targeted tests/conflict forecast).
- Landing: commit + push branch; integrator lands to direct-push
  `dev` (batch where applicable), verifies CI + live client, cleans
  branch/worktree, local branches match GitHub.
- Stop and report when: spec/code conflict, dependency choice needed
  (dependency choices are discussed first), budget exhausted, gate failure you
  cannot fix without editing a gate/test you don't own.
- Never: weaken tests, edit frozen acceptance, hand-edit
  lockfile/generated, restart services unless brief says so.

## Evidence bundle (on completion)
Diff stat · tests run + results · screenshots if visual · parity
boxes flipped · caveats/residuals · restart/reload needed?
```
