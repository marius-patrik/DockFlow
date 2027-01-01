# ADR-0040: Assistant over the direct API, no file mailbox

- Status: Accepted 2026-12-31
- Date: 2026-12-31
- Supersedes: ADR-0013

## Context

ADR-0013 wired the pinned Assistant conversation through a file
mailbox (`inbox/`/`outbox/`/`processed/` JSON files). The maintainer
rejected the mailbox: Dockflow already exposes its whole API as MCP
(ADR-0028) with an owner bearer, and conversations/messages already
persist in Postgres with per-conversation sequence cursors.

## Decision

The persisted Assistant conversation is the queue. The owner sends by
persisting a user message (Agent panel or context bus);
`assistant.send` returns the seq cursor. The assistant agent
connects over MCP with the `DOCKFLOW_MCP_TOKEN` bearer (owner
session) and calls `assistant.pending` for unanswered user messages
and `assistant.reply` to persist its answer directly. The panel
polls `assistant.poll` for the first assistant message after its
cursor. Owner-only (`DOCKFLOW_OWNER_EMAIL` or first registered
user); availability requires the MCP bearer to be configured, stated
honestly in `assistant.status`. Display name stays per-install
(`DOCKFLOW_ASSISTANT_NAME`, default 'Assistant').

## Consequences

No mailbox directories, no bridge env aliases, no file protocol to
watch. A late reply is just a later row in the conversation, so
nothing is lost across restarts. The assistant needs MCP access to
the install, which it already uses for the rest of the app API.
