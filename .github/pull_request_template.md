## Summary

<!-- What changed and why. Link the owning GitHub issue.

     Landing model: internal slices land through the integrator
     (batch-merged into `dev`, pushed directly — `dev` is the
     integration branch). PRs are for `dev` -> `main` promotion,
     external contributions, and risky schema/auth/deps/gate
     changes needing review. External PRs are never auto-merged
     or batch-landed; the maintainer approves any outside PR. -->

- Issue:
- Base branch: `dev` (promotion PRs: `main`)
- Risk tier (`bun .dev/scripts/risk-tier.ts`, see `.agents/AGENTS.md`):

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
- [ ] Contract complete (requirements and owning issue checklist
      match what this PR actually delivers; remaining rows named)
- [ ] Ready to merge: contract complete above and CI green on this
      exact head, mergeable and not behind base. Until both hold
      this PR stays a draft — ready means ready to merge, not
      ready for review (`.agents/skills/branch-and-stack.md`).
- [ ] UI change: screenshots attached (the PR screenshots workflow
      posts them for same-repo heads; attach manually otherwise),
      or marked not verified live
- [ ] UI change: screenshots reviewed (looked at the rendered
      result, not just attached; defects found are fixed or named)
- [ ] Owning GitHub issue updated in this change (plan/acceptance/progress)
- [ ] Docs updated in this change (`README.md` / `.agents/AGENTS.md` /
      `.agents/requirements/`, `.agents/plans/`, `.agents/requirements/`) where behaviour, architecture, or conventions changed
- [ ] No secrets, tokens, or `.env` values in the diff
- [ ] Licence: my contribution is licensed under AGPL-3.0-only, the
      same licence as Dockflow itself (see `LICENSE`; inbound =
      outbound, no separate CLA)
- [ ] Third-party code/assets: none added, or source + licence named
      below, the licence is compatible with AGPL-3.0-only, and its
      copyright/licence notices are preserved

## Notes

<!-- Risks, follow-ups, decisions needed. No secrets, tokens, or `.env` values. -->
