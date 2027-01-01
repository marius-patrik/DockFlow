# ADR-0030: Context bus + create-PR loop

Status: Accepted 2026-12-27. Contract: `.agents/requirements/context-bus.md`.

## Decision

Anything visible in Dockflow reaches an agent as a typed `ContextItem`
through one "Send to" surface (context menu, global toolbar, keybinding,
omnibar, palette, composer `@` mentions), rendered to one canonical
markdown block for Chat, Assistant and ACP alike. The loop closes in Source
Control: branch card with PR state/checks/review decision, create-PR
dialog (push-first, commit prefill, labels/reviewers, draft-with-agent
via a branch-diff context item), branch-from-issue with optional
send-to-agent, send-failing-checks, and per-hunk accept/reject of agent
edits (server re-derives the single-hunk patch from the live diff).

## Consequences

- New tRPC procedures (`integrations.githubBranchPullRequest`,
  `githubRepoMeta`, `git.pushBranch`, `git.branchCommits`, `git.hunks`,
  `git.applyHunk`, `context.capture` branch-diff) are MCP tools
  automatically (ADR-0028); destructive ones keep confirmation gates.
- Repo identity resolves from the `origin` remote; non-GitHub remotes
  explain themselves instead of offering dead actions.
- Verification: `.dev/scripts/context-bus-smoke.ts` (caps, rendering,
  sensitive exclusion, remote/prefill helpers, scratch-repo hunk
  reject/accept), `.dev/tests/unit/context-bus-pr.test.ts`.
