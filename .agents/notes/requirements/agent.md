# Agent requirements (`agent`)

Status: partial (PRD §5.8); open gaps: live model replies need a
provider key (the account's own in Keychain → Service keys, or the
host gateway's), and real coding-agent runs depend on the host's
installed CLIs and keys. Panel id `agent` in the
`PANEL_IDS` registry (`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope

Agent holds model conversations, ACP coding agents, and a pinned
Assistant conversation in one surface with a conversation sidebar.
The whole app API reaches these agents as MCP tools, so an agent
works with human-level control through the same API, permissions,
and confirmation gates as the UI.

## User-visible behaviour

- Models: AI SDK streaming chat over a LiteLLM gateway, with
  attachments, stop/regenerate/edit-last, a model picker plus
  free-text model entry, and XSS-safe markdown.
- Coding agents: Claude Code/Codex/Gemini/Mock ACP presets spawned
  on action over stdio, streamed output with replay, and a
  permission queue.
- Assistant: a pinned conversation wired to the user's own assistant
  agent through a file mailbox, as a general per-install mechanism.
- Context bus: typed context items from any panel (selection, file,
  diff, terminal, database, page, diagram, document, issue/PR) sent
  via menu, toolbar, keybinding, omnibar, palette, or @mentions to a
  model conversation, the Assistant, or a coding agent.

## API, data, and persistence

- Server procedures: the `agent` tRPC router (legacy alias `chat`),
  plus `acp`, `assistant`, `context`, and `mcp`; model and agent
  traffic runs on the server.
- Conversations and messages persist per account in Postgres
  (`conversations`, `chat_messages`) with a localStorage mirror;
  message sequence and read cursors are monotonic per conversation.

## Configuration

Preferences → Agent: `agent.*` (default model, system prompt,
temperature, send key, composer layout, message alignment, inline
assist). The Assistant display name and mailbox location are
per-install configuration. Provider keys are per-account in
Keychain → Service keys (provider, base URL, default model;
encrypted per account, plan `service-keys.md`), with the host
LiteLLM gateway as the fallback route (PRD §6).

## Invariants and security

- ACP filesystem and terminal access is restricted to the project
  root with an environment allowlist; `.env` files stay refused.
- Context items carry canonical rendering and caps, with
  sensitive-content exclusion before anything reaches a model.
- MCP destructive and secret tools are two-step confirmation-gated;
  host/files/DB/secret procedures carry host-access gating.

## Verification

`.dev/scripts/context-bus-smoke.ts`, `.dev/scripts/mcp-smoke.ts`,
`.dev/scripts/client-smoke.ts`, and `bun run verify`; the Mock ACP agent
is the smoke-tested preset.

## Links

- [PRD §5.8](../../PRD.md)
- Plans: [context bus](../plans/context-bus.md),
  [MCP app API](../plans/mcp-app-api.md),
  [host access](../plans/host-access.md)
- Decisions: [0011 LiteLLM gateway](../decisions/0011-litellm-gateway.md),
  [0012 ACP agents](../decisions/0012-acp-agents.md),
  [0013 Assistant bridge](../decisions/0013-assistant-bridge.md),
  [0028 entire app API as MCP](../decisions/0028-entire-app-api-as-mcp.md),
  [0030 context bus / create-PR loop](../decisions/0030-context-bus-create-pr-loop.md)
