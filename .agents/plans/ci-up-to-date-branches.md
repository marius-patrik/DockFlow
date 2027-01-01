# CI up-to-date branches + easy rebasing

Contract: PRs to `dev`/`main` merge only when the head contains
the current tip of the base and every required check succeeded.
No skipped required checks: every non-draft PR runs full CI.

## Enforcement

1. Branch protection on `dev` and `main`: PR required, Verify +
   Typecheck/Lint/Format/Dead code + Up-to-date required, strict
   up-to-date, no direct push.
2. Workflow `Up to date` (`.github/workflows/up-to-date.yml`, PRs
   only, seconds): compare API ancestor check; failure message
   names the fix (Update branch button / single-PR Update PR
   branches dispatch).
3. Repo setting `allow_update_branch: true` (Update branch button on PRs)
   and `allow_auto_merge: true`.

## Easy updating (`.github/workflows/update-branches.yml`)

- Manual dispatch for a single PR only — no push trigger, no mass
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
- Manual dispatch takes a single PR number (required), one update
  per PR at a time (per-PR concurrency group, never cancelled
  mid-run). The script's `--base` mode remains for local/manual use
  only; the workflow deliberately does not expose it.
- Promotion PR (`dev` -> `main`) is never auto-updated by merging `main`
  into `dev` directly (dev is PR-only): the workflow skips head=`dev` and
  the back-merge goes through its own PR (`main` -> `dev`).

## Costs / caveats

- Only the dispatched PR's head moves. Bot pushes use
  `GITHUB_TOKEN`, which does not retrigger workflows, so the updated
  head is proved when the PR is marked ready / edited or CI is
  dispatched on it. Drafts and `no-auto-update` are the per-PR
  opt-outs. No issue_comment trigger: it fired a skipped run on
  every comment.
- Auto-rebase force-pushes with lease: stacked PRs whose base is another
  PR head are not targeted (only `dev`/`main` bases), and the lease guard
  refuses to overwrite a head that moved since listing. Bot pushes use
  `GITHUB_TOKEN`, so they do not retrigger workflows.
