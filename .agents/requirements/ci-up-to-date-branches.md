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
   names the fix (Update branch button / single-PR Update PR
   branches dispatch).
3. Repo setting `allow_update_branch: true` (Update branch button on PRs) <!-- req:ci-up-to-date-branches-0007 -->
   and `allow_auto_merge: true`.

## Easy updating (`.github/workflows/update-branches.yml`) <!-- req:ci-up-to-date-branches-0008 -->

- Manual dispatch for a single PR only — no push trigger, no mass <!-- req:ci-up-to-date-branches-0009 -->
  sweep (root fix 2027-01-01: rebasing every PR on every `dev` push
  reset every head via `GITHUB_TOKEN` pushes that retrigger no
  workflows, so exact-head CI never ran, runs held
  `action_required`, and landing could not serialize). Landing
  serializes instead: dispatch for the PR about to land, its
  exact-head CI runs, it merges, then the next PR is updated; other
  PRs keep their heads and CI untouched until their turn. The
  dispatched PR, when behind its base, is rebased onto
  the base tip by `github-actions[bot]` (`.dev/scripts/update-pr-branches.ts`,
  conflict-free only, pushed `--force-with-lease` guarded by the listed
  head SHA — never a merge commit). Biome formatting of the files the PR
  changes is bot-committed in the same push (`style: biome format (bot)`);
  up-to-date PRs still get the formatting pass. Opt out per PR with the
  `no-auto-update` label; drafts are skipped. Conflicts abort clean, get
  the `needs-rebase` label + one comment, the label clears on the next
  successful rebase.
- Manual dispatch takes a single PR number (required), one update <!-- req:ci-up-to-date-branches-0010 -->
  per PR at a time (per-PR concurrency group, never cancelled
  mid-run). The script's `--base` mode remains for local/manual use
  the workflow deliberately does not expose it.
- Promotion PR (`dev` -> `main`) is never auto-updated by merging `main` <!-- req:ci-up-to-date-branches-0011 -->
  into `dev` directly (dev is PR-only): the workflow skips head=`dev` and
  the back-merge goes through its own PR (`main` -> `dev`).

## Costs / caveats <!-- req:ci-up-to-date-branches-0012 -->

- Only the dispatched PR's head moves. Bot pushes use <!-- req:ci-up-to-date-branches-0013 -->
  `GITHUB_TOKEN`, which does not retrigger workflows, so the updated
  head is proved when the PR is marked ready / edited or CI is
  dispatched on it. Drafts and `no-auto-update` are the per-PR
  opt-outs. No issue_comment trigger: it fired a skipped run on
  every comment.
- Auto-rebase force-pushes with lease: stacked PRs whose base is another <!-- req:ci-up-to-date-branches-0014 -->
  PR head are not targeted (only `dev`/`main` bases), and the lease guard
  refuses to overwrite a head that moved since listing. Bot pushes use
  `GITHUB_TOKEN`, so they do not retrigger workflows.
