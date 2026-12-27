# ADR-0013: Percy bridge via file mailbox

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Patrik wants to talk to Percy (this Muse agent) from Dockflow's Chat tab — 'access to this exact chat'. No Muse API/ACP endpoint exists (checked docs).

## Decision

File mailbox `~/workspace/percy-bridge/{inbox,outbox,processed}`: Dockflow writes inbox JSON atomically; a 5s-poll hook wakes the main chat relaying verbatim; Percy replies via outbox JSON + archives inbox to processed. Owner-only (`PERCY_BRIDGE_EMAIL` or first user). Client polls 2s, working/done/error states, 10-min timeout. Protocol: `ops/percy-bridge.md`.

## Consequences

Proven end-to-end 2026-12-27. Asynchronous (seconds, no token streaming); replies also appear in the main chat because it literally is that chat.
