# ADR-0002: Plain PostgreSQL, not Supabase

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

A caveat about the VM having 'no Docker/Postgres' briefly led to Supabase being suggested. Patrik corrected: Postgres simply wasn't installed yet — install it.

## Decision

Plain PostgreSQL everywhere: embedded cluster on the VM (data `.postgres-data/`, user/pass/db `dockflow`, port 5432) + Drizzle ORM. Never re-propose Supabase.

## Consequences

Full control, no vendor auth/storage coupling; we own backups/ops. Embedded-Postgres-as-root quirks are handled in `ops/ensure-stack.sh` (user recreation, perms).
