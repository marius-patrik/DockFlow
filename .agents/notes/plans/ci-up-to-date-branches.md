# CI up-to-date branches + easy rebasing (Patrik 2026-12-28)

Contract: batch (`agent/land-*`/`agent/batch-*`) and promotion
(`dev` -> `main`) PRs merge only when the head contains the current
tip of the base. `dev` itself is direct-push by the integrator with
no required-check gate; dev branch protection is deferred
(PLAN DECISIONS row 159, Patrik 2026-12-28). Per-slice PRs skip CI
and up-to-date gating (local preflight + targeted tests prove the
slice; its batch/dev push proves the tree).

## Enforcement

1. Branch protection on `main`: Verify + Typecheck/Lint/Format/Dead
   code + Up-to-date required for promotion. `dev` has no PR
   requirement and no strict up-to-date gate.
2. CI job `Up to date with base` (`.github/workflows/ci.yml`, PRs only,
   seconds): `git merge-base --is-ancestor origin/<base> <head>`; failure
   message names the fix (`/update-branch`, `/rebase`, Update branch button).
3. Repo setting `allow_update_branch: true` (Update branch button on PRs)
   and `allow_auto_merge: true`.

## Easy updating (`.github/workflows/update-branches.yml`)

- Push to `dev`/`main` (Patrik 2026-12-28 01:40): every open non-draft
  same-repo PR targeting that base whose head is behind is rebased onto
  the base tip by `github-actions[bot]` (`.dev/scripts/update-pr-branches.ts`,
  conflict-free only, pushed `--force-with-lease` guarded by the listed
  head SHA — never a merge commit). Biome formatting of the files the PR
  changes is bot-committed in the same push (`style: biome format (bot)`);
  up-to-date PRs still get the formatting pass. Opt out per PR with the
  `no-auto-update` label; drafts are skipped. Conflicts abort clean, get
  the `needs-rebase` label + one comment, the label clears on the next
  successful rebase.
- Hourly schedule catches anything a push run missed; manual dispatch
  takes a base (`dev`/`main`/`all`) or a single PR number.
- PR comments from owner/member/collaborator: `/update-branch` and
  `/rebase` both run the same bot rebase + formatting for that PR
  (explicit command lifts draft/`no-auto-update` skips; same-repo heads
  only, never `dev`/`main`, never forks; conflict aborts, labels
  `needs-rebase`, comments).
- Promotion PR (`dev` -> `main`) is never auto-updated by merging `main`
  into `dev` directly (dev is PR-only): the workflow skips head=`dev` and
  the back-merge goes through its own PR (`main` -> `dev`).

## Costs / caveats

- Every `dev` merge updates all open PR heads, which re-runs CI on each.
  That is the price of strict up-to-date; drafts and `no-auto-update`
  are the pressure valves. Merge queue would remove the churn but changes
  the landing model — Patrik decision if the storm hurts.
- `dev` does not require Verify green yet (CI-red backlog would brick
  landing, including the CI-fix PRs); only up-to-date is required there.
  Add Verify/Typecheck/Lint/Format/Dead code to `dev` once CI is green.
- Auto-rebase force-pushes with lease: stacked PRs whose base is another
  PR head are not targeted (only `dev`/`main` bases), and the lease guard
  refuses to overwrite a head that moved since listing. Bot pushes use
  `GITHUB_TOKEN`, so they do not retrigger workflows.
