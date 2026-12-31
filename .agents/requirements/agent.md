# Agent requirements (`agent`) <!-- req:agent-0001 -->

Status: partial (PRD §5.8); open gaps: live model replies need a <!-- req:agent-0002 -->
provider key (the account's own in Keychain → Service keys, or the
host gateway's), and real coding-agent runs depend on the host's
installed CLIs and keys. Panel id `agent` in the
`PANEL_IDS` registry (`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope <!-- req:agent-0003 -->

Agent holds model conversations, ACP coding agents, and a pinned <!-- req:agent-0004 -->
Assistant conversation in one surface with a conversation sidebar.
The whole app API reaches these agents as MCP tools, so an agent
works with human-level control through the same API, permissions,
and confirmation gates as the UI.

## User-visible behaviour <!-- req:agent-0005 -->

- Models: AI SDK streaming chat over a LiteLLM gateway, with <!-- req:agent-0006 -->
  attachments, stop/regenerate/edit-last, a model picker plus
  free-text model entry, and XSS-safe markdown.
- Coding agents: Claude Code/Codex/Gemini/Mock ACP presets spawned <!-- req:agent-0007 -->
  on action over stdio, streamed output with replay, and a
  permission queue.
- Assistant: a pinned conversation wired to the user's own assistant <!-- req:agent-0008 -->
  agent through a file mailbox, as a general per-install mechanism.
- Context bus: typed context items from any panel (selection, file, <!-- req:agent-0009 -->
  diff, terminal, database, page, diagram, document, issue/PR) sent
  via menu, toolbar, keybinding, omnibar, palette, or @mentions to a
  model conversation, the Assistant, or a coding agent.

## API, data, and persistence <!-- req:agent-0010 -->

- Server procedures: the `agent` tRPC router (legacy alias `chat`), <!-- req:agent-0011 -->
  plus `acp`, `assistant`, `context`, and `mcp`; model and agent
  traffic runs on the server.
- Conversations and messages persist per account in Postgres <!-- req:agent-0012 -->
  (`conversations`, `chat_messages`) with a localStorage mirror;
  message sequence and read cursors are monotonic per conversation.

## Configuration <!-- req:agent-0013 -->

Preferences → Agent: `agent.*` (default model, system prompt, <!-- req:agent-0014 -->
temperature, send key, composer layout, message alignment, inline
assist). The Assistant display name and mailbox location are
per-install configuration. Provider keys are per-account in
Keychain → Service keys (provider, base URL, default model;
encrypted per account, plan `service-keys.md`), with the host
LiteLLM gateway as the fallback route (PRD §6).

## Invariants and security <!-- req:agent-0015 -->

- ACP filesystem and terminal access is restricted to the project <!-- req:agent-0016 -->
  root with an environment allowlist; `.env` files stay refused.
- Context items carry canonical rendering and caps, with <!-- req:agent-0017 -->
  sensitive-content exclusion before anything reaches a model.
- MCP destructive and secret tools are two-step confirmation-gated; <!-- req:agent-0018 -->
  host/files/DB/secret procedures carry host-access gating.

## Verification <!-- req:agent-0019 -->

`.dev/scripts/context-bus-smoke.ts`, `.dev/scripts/mcp-smoke.ts`, <!-- req:agent-0020 -->
`.dev/scripts/client-smoke.ts`, and `bun run verify`; the Mock ACP agent
is the smoke-tested preset.

## Links <!-- req:agent-0021 -->

- [PRD §5.8](../PRD.md) <!-- req:agent-0022 -->
- Plans: [context bus](../plans/context-bus.md), <!-- req:agent-0023 -->
  [MCP app API](../plans/mcp-app-api.md),
  [host access](../plans/host-access.md)
- Decisions: [0011 LiteLLM gateway](../decisions/0011-litellm-gateway.md), <!-- req:agent-0024 -->
  [0012 ACP agents](../decisions/0012-acp-agents.md),
  [0013 Assistant bridge](../decisions/0013-assistant-bridge.md),
  [0028 entire app API as MCP](../decisions/0028-entire-app-api-as-mcp.md),
  [0030 context bus / create-PR loop](../decisions/0030-context-bus-create-pr-loop.md)
