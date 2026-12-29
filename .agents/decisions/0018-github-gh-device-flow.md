# ADR-0018: GitHub login via gh CLI device flow (plus OAuth/PAT options)

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

GitHub OAuth provider is wired but the maintainer doesn't want to create an OAuth app. Device flow normally still needs a client ID; reusing another app's public client ID was considered and rejected as impersonation.

## Decision

Server spawns `gh auth login --web` with per-user `GH_CONFIG_DIR=data/gh/<user>/` (0700, `--insecure-storage` for isolation), parses the one-time code, UI shows code + link and polls; token stored AES-256-GCM encrypted in `github_connections`, Octokit falls back to it. `GH_BIN` override. Logout is local only (no GitHub revocation).

## Consequences

No app, no secret, legitimate scopes, revocable in GitHub settings. Depends on `gh` on the VM and correct prompt/proxy handling — login failure reported 2026-12-27, debugging in flight.

## Amendment (2026-12-29)

Superseded in part: GitHub sign-in supports all options — own OAuth public client_id, PAT fallback, and the working `gh` device flow. The device flow remains a supported path; 'no OAuth app' is no longer the rule.
