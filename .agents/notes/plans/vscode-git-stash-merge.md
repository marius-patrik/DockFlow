# VS Code git stash + merge commands (§30 remainder)

Contract: the two remaining §30 Git commands with a real handler
surface — `git.stash` and `git.merge` — work end to end as general
Source Control capability, then register under their VS Code ids.
No profile branches, no new dependencies. Debug/extensions/tasks/
snippets/sync/update/workspace-symbols commands stay out of the
catalogue (no handler), never faked.

## Server (auto-MCP via tRPC registry)

New `src/server/git/stash-merge-procedures.ts`, host-access gated
(`hostProcedure`), local repo and SSH remote host both supported
(argv-only `remoteGit`, `git.raw` locally):

- `git.stashList` → `{ stashes: [{ index, ref, branch, message }] }`
  parsed by pure `src/lib/git/parse-stash-list.ts` from
  `git stash list --format=%gd%x00%gs` (junk-tolerant).
- `git.stashPush { message?, includeUntracked? }` →
  `git stash push [--include-untracked] [-m message]`;
  message trimmed, max 500 chars. Clean tree is reported honestly
  (`stashed: false`) from git's own output.
- `git.stashPop { index? }` / `git.stashApply { index? }` /
  `git.stashDrop { index }` — index integer 0–999, ref built as
  `stash@{n}` server-side, never client-supplied.
- `git.merge { branch }` — branch validated by
  `validateBranchName`; `git merge --no-edit <branch>`; conflict
  output surfaces as the procedure error (repo left mid-merge for
  the user to resolve in Source Control, same as VS Code).

## Client

- Source Control panel menu gains: Stash changes… (dialog: optional
  message + include-untracked), Stash pop (latest), Merge branch…
  (dialog listing non-current local branches). Toasts report the
  server output; git queries invalidate after every mutation.
- Canonical commands `git.stash-command` / `git.merge-command`
  delegate to the panel toolbar actions (same pattern as
  `git.branch-command`); VS Code aliases `git.stash` ("Stash") and
  `git.merge` ("Merge Branch...") in
  `src/lib/vscode-command-aliases.ts`. No default keybindings
  (VS Code ships none for these).
- EN/CS/SK strings for the new dialog/menu labels.

## Verification

- Unit: stash-list parser (normal, custom message, junk lines),
  alias catalogue contains `git.stash`/`git.merge` and still
  excludes no-handler ids.
- Biome error-level clean on touched files; bun-build syntax check
  panel + server router.
- Parity §30: flip `git.stash` + `git.merge` only.
