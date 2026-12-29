## Summary

<!-- What changed and why. Link the PLAN row (`.agents/PLAN.md` TODO/BACKLOG/DECISIONS section) or issue.

     Landing model: internal slices land through the integrator
     (batch-merged into `dev`, pushed directly — `dev` is the
     integration branch). PRs are for `dev` -> `main` promotion,
     external contributions, and risky schema/auth/deps/gate
     changes needing review. External PRs are never auto-merged
     or batch-landed; the maintainer approves any outside PR. -->

- TODO row / issue:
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
- [ ] UI change: screenshots attached (the PR screenshots workflow
      posts them for same-repo heads; attach manually otherwise),
      or marked not verified live
- [ ] Owning `.agents/PLAN.md` row updated in this change (status/counts/branch)
- [ ] Docs updated in this change (`README.md` / `.agents/AGENTS.md` /
      `.agents/notes/requirements/`, `.agents/notes/plans/`, `.agents/notes/requirements/`) where behaviour, architecture, or conventions changed
- [ ] No secrets, tokens, or `.env` values in the diff
- [ ] Licence: my contribution is licensed under AGPL-3.0-only, the
      same licence as Dockflow itself (see `LICENSE`; inbound =
      outbound, no separate CLA)
- [ ] Third-party code/assets: none added, or source + licence named
      below, the licence is compatible with AGPL-3.0-only, and its
      copyright/licence notices are preserved

## Notes

<!-- Risks, follow-ups, decisions needed. No secrets, tokens, or `.env` values. -->
