# CI up-to-date branches + easy rebasing <!-- req:ci-up-to-date-branches-0001 -->

Preserved contract detail (former plan: ci-up-to-date-branches.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ci-up-to-date-branches-0002 -->

Contract: PRs to `dev`/`main` merge only when the head contains <!-- req:ci-up-to-date-branches-0003 -->
the current tip of the base and every required check succeeded.
No skipped required checks: every non-draft PR runs full CI.

## Enforcement <!-- req:ci-up-to-date-branches-0004 -->

1. Branch protection on `dev` and `main`: PR required, Verify + <!-- req:ci-up-to-date-branches-0005 -->
   Typecheck/Lint/Format/Dead code + Up-to-date required, strict
   up-to-date, no direct push.
2. Workflow `Up to date` (`.github/workflows/up-to-date.yml`, PRs <!-- req:ci-up-to-date-branches-0006 -->
   only, seconds): compare API ancestor check; failure message
   names the fix (Update branch button / auto-rebase sweep).
3. Repo setting `allow_update_branch: true` (Update branch button on PRs) <!-- req:ci-up-to-date-branches-0007 -->
   and `allow_auto_merge: true`.

## Easy updating (`.github/workflows/update-branches.yml`) <!-- req:ci-up-to-date-branches-0008 -->

- Push to `dev`/`main`: every open non-draft <!-- req:ci-up-to-date-branches-0009 -->
  same-repo PR targeting that base whose head is behind is rebased onto
  the base tip by `github-actions[bot]` (`.dev/scripts/update-pr-branches.ts`,
  conflict-free only, pushed `--force-with-lease` guarded by the listed
  head SHA — never a merge commit). Biome formatting of the files the PR
  changes is bot-committed in the same push (`style: biome format (bot)`);
  up-to-date PRs still get the formatting pass. Opt out per PR with the
  `no-auto-update` label; drafts are skipped. Conflicts abort clean, get
  the `needs-rebase` label + one comment, the label clears on the next
  successful rebase.
- Manual dispatch takes a base (`dev`/`main`/`all`) or a single PR <!-- req:ci-up-to-date-branches-0010 -->
  number. Sweeps never cancel mid-run; GitHub keeps only the newest
  pending sweep per base and it fetches the base tip per PR, so it
  rebases onto the newest tip.
- Promotion PR (`dev` -> `main`) is never auto-updated by merging `main` <!-- req:ci-up-to-date-branches-0011 -->
  into `dev` directly (dev is PR-only): the workflow skips head=`dev` and
  the back-merge goes through its own PR (`main` -> `dev`).

## Costs / caveats <!-- req:ci-up-to-date-branches-0012 -->

- Every `dev`/`main` push rebases all behind open PR heads targeting <!-- req:ci-up-to-date-branches-0013 -->
  that base. Bot pushes use `GITHUB_TOKEN`, which does not retrigger
  workflows, so the sweep costs one workflow run per base push.
  Drafts and `no-auto-update` are the per-PR opt-outs. No
  issue_comment trigger: it fired a skipped run on every comment.
- Auto-rebase force-pushes with lease: stacked PRs whose base is another <!-- req:ci-up-to-date-branches-0014 -->
  PR head are not targeted (only `dev`/`main` bases), and the lease guard
  refuses to overwrite a head that moved since listing. Bot pushes use
  `GITHUB_TOKEN`, so they do not retrigger workflows.
