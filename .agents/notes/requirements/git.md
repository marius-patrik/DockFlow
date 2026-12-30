# Source Control requirements (`git`)

Status: done (PRD §5.3). Panel id `git` in the `PANEL_IDS` registry
(`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope

Source Control is the local git surface for the active repo: status,
staging, committing, branches, sync, history, and diffs. Remote
repository work (issues, pull requests, Actions) belongs to the
Repository panel; the create-PR loop connects the two through the
context bus.

## User-visible behaviour

- One unified tab/sidebar component differing only in density; a
  sidebar diff click opens the Source Control tab with the pending
  selection.
- Stage/unstage/discard across worktree, staged, and untracked
  changes; commit; branch operations; fetch/pull/push; log; Monaco
  diffs with word-level highlighting.
- A branch card shows PR state, checks, and review, with a create-PR
  dialog, branch-from-issue, send-failing-checks, and per-hunk
  accept/reject (context bus).
- Tools live in the chrome: global toolbar focused-target actions for
  the selected change, omnibar (git), context menu, and keybindings.

## API, data, and persistence

- Server procedures: the `git` tRPC router (inspection, staging,
  branch, sync, stash/merge, rebase, hunk) plus `repos` for the
  active-repo root; git itself runs on the server. Every procedure
  projects as an MCP tool with the same permissions.
- The repository on the serving host is the source of truth; panel
  state and settings persist per account in localStorage and Postgres.

## Configuration

Preferences → Workspace: `git.*` (autofetch and period, commit
template, smart commit, sync confirmation, decorations, blame editor
decoration, history graph, diff ignore-whitespace, parent-folder repo
discovery).

## Invariants and security

- Repo roots resolve through validated repo ids and the shared
  path/symlink guards; refs and branch names validate server-side.
- `.env` content stays out of diffs and agent surfaces; credentials
  travel through askpass environment, outside argv, URLs, and config.
- Destructive operations are explicit user actions in the UI and
  two-step confirmation-gated as MCP tools.

## Verification

`.dev/scripts/client-smoke.ts`, `.dev/scripts/context-bus-smoke.ts`,
`.dev/scripts/security-smoke.ts`, and `bun run verify`; UI changes carry
PR screenshots of the live client.

## Links

- [PRD §5.3](../../PRD.md) · [VS Code requirements](vscode.md)
- Plans: [repo selector](../requirements/repo-selector.md),
  [context bus](../plans/context-bus.md),
  [global toolbar](../requirements/global-toolbar.md)
- Decisions: [0007 hook/contribution systems](../decisions/0007-hook-contribution-systems.md),
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [0030 context bus / create-PR loop](../decisions/0030-context-bus-create-pr-loop.md)
