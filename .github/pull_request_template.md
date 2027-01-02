## Summary

<!-- What changed and why.

     Landing model (defined once in `.agents/skills/book-merge.md`):
     finished work lands on `dev` only through a PR — this task's own
     PR, or one book PR folding many finished branches. No direct
     pushes or integrator batches. External PRs merge only with the
     maintainer's approval and are never auto-merged. PR #886 must
     not merge (dfconfig guardrail, `.agents/AGENTS.md`). -->

- Base branch: `dev` (promotion PRs: `main`)
- Risk tier (`bun .dev/scripts/risk-tier.ts`, see `.agents/AGENTS.md`):

### Binding

<!-- One binding block per bound issue. A book PR repeats this block
     per constituent issue and names its constituents and exact
     counts. `Refs #n` does not bind. -->

Advances #<issue> — or — Closes #<issue>

- Completed by this PR:
  - [x] <checklist row>
- Remaining after this PR:
  - [ ] <checklist row, or "none — Closes">

## Scope

<!-- Files/areas touched. Call out anything deliberately not touched. -->

## Verification

<!-- Exact commands run and results. Name skipped checks; do not claim
     UI acceptance from headless checks alone — say "not verified live"
     when the rendered app was not exercised. -->

- [ ] `bun run typecheck`
- [ ] Targeted tests: `bun test <path>`
- [ ] `bun run lint` / format on touched files
- [ ] Code review complete
- [ ] Ready to merge under the one definition in
      `.agents/skills/branch-and-stack.md` (contract complete,
      exact-head CI green, mergeable and not behind base, review
      complete, screenshots reviewed where UI changed). Until it
      holds, this PR stays a draft and bound issues stay In Progress.
- [ ] UI change: canonical screenshots current at
      `.dev/screenshots/<surface-id>.png` for every changed surface
      (named here), landed before the exact-head CI run, and
      reviewed — or marked not verified live
- [ ] Owning GitHub issue updated in this change (plan/acceptance/progress,
      checklist rows completed vs remaining matching the binding above)
- [ ] Docs updated in this change (`.agents/PRD.md` / `.agents/AGENTS.md` /
      `.agents/requirements/`, owning GitHub issue) where behaviour,
      architecture, or conventions changed
- [ ] No secrets, tokens, or `.env` values in the diff
- [ ] Licence: my contribution is licensed under AGPL-3.0-only, the
      same licence as Dockflow itself (see `LICENSE`; inbound =
      outbound, no separate CLA)
- [ ] Third-party code/assets: none added, or source + licence named
      below, the licence is compatible with AGPL-3.0-only, and its
      copyright/licence notices are preserved

## Notes

<!-- Risks, follow-ups, decisions needed (one at a time, context first,
     Draft decision issue — `.agents/skills/decision-asking.md`).
     No secrets, tokens, or `.env` values. -->
