# ADR-0018: GitHub login via OAuth only

- Status: Accepted 2026-12-27; amended 2026-12-29 and 2026-12-31
  (the 2026-12-31 amendment below is the current decision and
  supersedes the `gh` CLI and PAT login paths)
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

GitHub OAuth provider is wired but the maintainer doesn't want to create an OAuth app. Device flow normally still needs a client ID; reusing another app's public client ID was considered and rejected as impersonation.

## Decision

Server spawns `gh auth login --web` with per-user `GH_CONFIG_DIR=data/gh/<user>/` (0700, `--insecure-storage` for isolation), parses the one-time code, UI shows code + link and polls; token stored AES-256-GCM encrypted in `github_connections`, Octokit falls back to it. `GH_BIN` override. Logout is local only (no GitHub revocation).

## Consequences

No app, no secret, legitimate scopes, revocable in GitHub settings. Depends on `gh` on the VM and correct prompt/proxy handling — login failure reported 2026-12-27, debugging in flight.

## Amendment (2026-12-29)

Superseded in part: GitHub sign-in supports all options — own OAuth public client_id, PAT fallback, and the working `gh` device flow. The device flow remains a supported path; 'no OAuth app' is no longer the rule.

## Amendment (2026-12-31)

Superseding the decisions above (Patrik, 2026-12-31; issue #1839):
GitHub connection is OAuth only. The sole login path is the OAuth
app — public client_id only, OAuth device flow over HTTPS, no
client secret anywhere (see `.agents/requirements/auth.md` for the
host configuration). The `gh` CLI login (`gh auth login`, per-user
`GH_CONFIG_DIR`, `GH_BIN`) and the personal access token (PAT)
login are removed: neither may be offered in the UI or accepted
by the server, and no PAT material is stored for login. The OAuth
token is stored AES-256-GCM encrypted in `github_connections`;
disconnect is local token removal only (no GitHub revocation).

This does not remove the PAT account-management web links in the
GitHub account UI (`.agents/requirements/github.md` §1): those
link out to the connected host's own token pages, where listing,
creating, and revoking PATs remains web-only. They are account
management on GitHub itself, distinct from connecting Dockflow,
and a PAT created there is not accepted as a Dockflow login.
