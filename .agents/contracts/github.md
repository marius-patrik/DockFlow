# Repository contract (`github`)

Status: partial (PRD §5.4), parity 171/176 in the requirements
checklist; the remaining boxes and the personal-access-token
connection option are the open gaps. Panel id `github` in the
`PANEL_IDS` registry (`src/lib/layout/panel-ids.ts`).

## Purpose and scope

Repository is a full in-app GitHub client: every accessible repo and
the surfaces around it — code, issues, pull requests, Actions,
releases, security, Projects, Insights, Packages, wiki, discussions,
gists, orgs/teams, notifications, global search, and Explore — read
and written inside the tab. Local git work belongs to Source Control.

## User-visible behaviour

- Repo list with full pagination, search, sort, and filter; repo
  detail with README, files, branches, commits, issues, pull
  requests, Actions, and releases.
- Issue/PR view, comment, create, close/reopen, merge, review
  submission, and pending reviews; revert/cherry-pick through real
  git; Codespaces and Copilot settings; EN/CS/SK throughout.
- Links open in-app; "Open in browser tab" is an explicit context
  action targeting Dockflow's Browser tab.
- The repo selector offers clone-and-open or open-in-Repository for
  uncloned repos, and the active repo drives this panel's selection.

## API, data, and persistence

- Server procedures: the `integrations` tRPC namespace (GitHub
  procedure groups) plus `githubAuth` and `repos`; Octokit runs
  server-side. Every procedure projects as an MCP tool.
- Connection state persists per account in `github_connections`;
  tokens are AES-256-GCM encrypted at rest with per-user `gh`
  configuration. Last route and panel state persist per account in
  localStorage and Postgres.

## Configuration

Connection options: the `gh` CLI device flow (live, including GitHub
Enterprise hostname), an own OAuth app enabled by host configuration,
and a personal access token as backlog direction (PRD §7). Interface
language follows `general.language`.

## Invariants and security

- Tokens stay server-side, encrypted at rest, and reach git through
  askpass environment — outside argv, URLs, and config files.
- Enterprise hostnames validate server-side, with loopback and
  private literals refused.
- Destructive operations carry typed or explicit confirmation in the
  UI and two-step confirmation as MCP tools.

## Verification

`.dev/scripts/github-smoke.ts`, `.dev/scripts/repo-selector-smoke.ts`,
`.dev/scripts/client-smoke.ts`, and `bun run verify`; parity boxes flip
only with end-to-end verification.

## Links

- [PRD §5.4](../PRD.md) · [GitHub requirements](../requirements/github.md)
- Plans: [GitHub client](../notes/plans/github-client.md),
  [repo selector](../notes/plans/repo-selector.md),
  [Codespaces/Copilot](../notes/plans/github-codespaces-copilot.md),
  [i18n](../notes/plans/github-i18n.md)
- Decisions: [0018 gh device flow](../decisions/0018-github-gh-device-flow.md),
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [0022 parity checklists](../decisions/0022-parity-checklists.md)
