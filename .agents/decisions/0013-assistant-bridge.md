# ADR-0013: Assistant bridge via file mailbox

- Status: Superseded by ADR-0040 (2026-12-31)
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Any Dockflow owner can talk to their own assistant agent from the Chat tab. The bridge is agent-agnostic: any process that watches the mailbox can answer. Display name is per-install (DOCKFLOW_ASSISTANT_NAME, default 'Assistant').

## Decision

File mailbox `~/workspace/assistant-bridge/{inbox,outbox,processed}`: Dockflow writes inbox JSON atomically; a 5s-poll hook wakes the main chat relaying verbatim; Assistant replies via outbox JSON + archives inbox to processed. Owner-only (`ASSISTANT_BRIDGE_EMAIL` or first user). Client polls 2s, working/done/error states, 10-min timeout. Protocol: `.dev/ops/assistant-bridge.md`.

## Consequences

Proven end-to-end 2026-12-27. Asynchronous (seconds, no token streaming); replies also appear in the main chat because it literally is that chat.

## Amendment (2026-12-29)

User-visible surface is the Agent panel (not Chat); the bridge is the general assistant bridge, with no person-specific special case in the product.
