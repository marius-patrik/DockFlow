# ADR-0002: Plain PostgreSQL, not Supabase

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

A caveat about the VM having 'no Docker/Postgres' briefly led to Supabase being suggested. The maintainer corrected: Postgres simply wasn't installed yet — install it.

## Decision

Plain PostgreSQL everywhere: embedded cluster on the VM (data `.postgres-data/`, user/pass/db `dockflow`, port 5432) + Drizzle ORM. Never re-propose Supabase.

## Consequences

Full control, no vendor auth/storage coupling; we own backups/ops. Embedded-Postgres-as-root quirks are handled in `.dev/ops/ensure-stack.sh` (user recreation, perms).

## Amendment (2026-12-29)

Plain PostgreSQL + Drizzle remains governing. Deployment is self-hosting with the server able to run anywhere (live client currently served from the serving host); the embedded-VM-cluster detail above is historical. DB wiring is BACKLOG after PLAN TODO zero.
