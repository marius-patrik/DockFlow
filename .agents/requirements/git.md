# Source Control requirements (`git`) <!-- req:git-0001 -->

Status: done (PRD §5.3). Panel id `git` in the `PANEL_IDS` registry <!-- req:git-0002 -->
(`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope <!-- req:git-0003 -->

Source Control is the local git surface for the active repo: status, <!-- req:git-0004 -->
staging, committing, branches, sync, history, and diffs. Remote
repository work (issues, pull requests, Actions) belongs to the
Repository panel; the create-PR loop connects the two through the
context bus.

## User-visible behaviour <!-- req:git-0005 -->

- One unified tab/sidebar component differing only in density; a <!-- req:git-0006 -->
  sidebar diff click opens the Source Control tab with the pending
  selection.
- Stage/unstage/discard across worktree, staged, and untracked <!-- req:git-0007 -->
  changes; commit; branch operations; fetch/pull/push; log; Monaco
  diffs with word-level highlighting.
- A branch card shows PR state, checks, and review, with a create-PR <!-- req:git-0008 -->
  dialog, branch-from-issue, send-failing-checks, and per-hunk
  accept/reject (context bus).
- Tools live in the chrome: global toolbar focused-target actions for <!-- req:git-0009 -->
  the selected change, omnibar (git), context menu, and keybindings.

## API, data, and persistence <!-- req:git-0010 -->

- Server procedures: the `git` tRPC router (inspection, staging, <!-- req:git-0011 -->
  branch, sync, stash/merge, rebase, hunk) plus `repos` for the
  active-repo root; git itself runs on the server. Every procedure
  projects as an MCP tool with the same permissions.
- The repository on the serving host is the source of truth; panel <!-- req:git-0012 -->
  state and settings persist per account in localStorage and Postgres.

## Configuration <!-- req:git-0013 -->

Preferences → Workspace: `git.*` (autofetch and period, commit <!-- req:git-0014 -->
template, smart commit, sync confirmation, decorations, blame editor
decoration, history graph, diff ignore-whitespace, parent-folder repo
discovery).

## Invariants and security <!-- req:git-0015 -->

- Repo roots resolve through validated repo ids and the shared <!-- req:git-0016 -->
  path/symlink guards; refs and branch names validate server-side.
- `.env` content stays out of diffs and agent surfaces; credentials <!-- req:git-0017 -->
  travel through askpass environment, outside argv, URLs, and config.
- Destructive operations are explicit user actions in the UI and <!-- req:git-0018 -->
  two-step confirmation-gated as MCP tools.

## Verification <!-- req:git-0019 -->

`.dev/scripts/client-smoke.ts`, `.dev/scripts/context-bus-smoke.ts`, <!-- req:git-0020 -->
`.dev/scripts/security-smoke.ts`, and `bun run verify`; UI changes carry
PR screenshots of the live client.

## Links <!-- req:git-0021 -->

- [PRD §5.3](../PRD.md) · [VS Code requirements](vscode.md) <!-- req:git-0022 -->
- Plans: [repo selector](../requirements/repo-selector.md), <!-- req:git-0023 -->
  [context bus](../plans/context-bus.md),
  [global toolbar](../requirements/global-toolbar.md)
- Decisions: [0007 hook/contribution systems](../decisions/0007-hook-contribution-systems.md), <!-- req:git-0024 -->
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [0030 context bus / create-PR loop](../decisions/0030-context-bus-create-pr-loop.md)
