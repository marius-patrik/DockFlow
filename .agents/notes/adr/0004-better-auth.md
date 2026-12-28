# ADR-0004: Better Auth for authentication

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Per-account data everywhere needs sessions, email/password, and social providers with service-use scopes (GitHub/Google/Apple APIs, not just login).

## Decision

Better Auth with Drizzle adapter on Postgres. Email/password live; GitHub/Google/Apple providers wired with service scopes + account linking, env-gated until credentials exist. One account control only (sidebar footer).

## Consequences

Auth + token storage/refresh handled; providers stay dark until Patrik creates OAuth apps (PLAN.md). Apple cannot go live on 127.0.0.1 (paid account + verified HTTPS domain).
