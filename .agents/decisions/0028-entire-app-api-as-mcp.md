# ADR-0028: Entire app API exposed as MCP

Status: Accepted 2026-12-27. Contract: `.agents/requirements/mcp-app-api.md`.

## Decision

AI features work by exposing the entire Dockflow app API as an MCP
server (`POST /api/mcp`, `@modelcontextprotocol/server` — the v2 split
of `@modelcontextprotocol/sdk`, already in the tree transitively).
Every tRPC procedure becomes a tool by router introspection
(`dockflow_<path>`), client-only actions become UI-intent tools the
user's client executes, state becomes resources, workflows become
prompts. Chat (meta-tools), ACP agents (`mcpServers`) and Assistant
(bridge payload) consume the same surface.

Auth is the Better Auth session, or `DOCKFLOW_MCP_TOKEN` bearer acting
as the owner account for headless agents. Destructive/secret tools are
gated by a two-step confirmation token bound to user+tool+input.

## Consequences

- Agents get exactly human-level control through the same API,
  permissions and gates; no bespoke per-feature AI plumbing.
- A new tRPC procedure is automatically an MCP tool with its zod
  schema; the `mcp.*` polling router is the one exclusion.
- Confirmation summaries must be surfaced to the human by consumers;
  the gate enforces the pause, the consumer enforces the conversation.

## Amendment (2026-12-29)

Consumers are the Agent panel, ACP agents and the assistant bridge.
