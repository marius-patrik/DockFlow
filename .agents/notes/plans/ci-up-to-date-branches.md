# CI up-to-date branches + easy rebasing (Patrik 2026-12-28)

Contract: a PR merges only when its head contains the current tip of its
base. `agent/*` -> `dev` contains latest `dev`; promotion `dev` -> `main`
contains latest `main` (after a promotion, `main` is merged back into `dev`
by PR before the next promotion).

## Enforcement (three layers, same rule)

1. Branch protection, `dev` and `main`: required status checks with
   `strict: true` ("require branches to be up to date before merging").
   `dev` requires `Up to date with base`; `main` requires that plus
   Verify/Typecheck/Lint/Format/Dead code. Admins included, PR-only,
   no force push/deletion (unchanged).
2. CI job `Up to date with base` (`.github/workflows/ci.yml`, PRs only,
   seconds): `git merge-base --is-ancestor origin/<base> <head>`; failure
   message names the fix (`/update-branch`, `/rebase`, Update branch button).
3. Repo setting `allow_update_branch: true` (Update branch button on PRs)
   and `allow_auto_merge: true`.

## Easy updating (`.github/workflows/update-branches.yml`)

- Push to `dev`/`main`: every open non-draft same-repo PR targeting that
  base whose head is behind gets the base merged in via the GitHub
  update-branch API (`scripts/update-pr-branches.ts`, expected-head-SHA
  guarded). Opt out per PR with the `no-auto-update` label; drafts are
  skipped. Conflicts get the `needs-rebase` label + one comment, the label
  clears on the next successful update.
- Hourly schedule catches anything a push run missed; manual dispatch
  takes a base (`dev`/`main`/`all`) or a single PR number.
- PR comments from owner/member/collaborator: `/update-branch` merges the
  base in; `/rebase` rebases the head onto the base and force-pushes with
  lease (same-repo `agent/*` heads only, never `dev`/`main`, never forks;
  conflict aborts, labels `needs-rebase`, comments).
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
- Update-branch merges (not rebases) by default: safe for stacked/shared
  branches, no force push. `/rebase` is the explicit linear-history option.
