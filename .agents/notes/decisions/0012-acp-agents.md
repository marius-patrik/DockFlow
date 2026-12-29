# ADR-0012: ACP for coding agents

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Chat should also drive coding agents (Claude Code, Codex, Gemini) with tool calls, diffs, plans and permission prompts — not just model chat.

## Decision

Agent Client Protocol via `@agentclientprotocol/sdk`: presets spawned on explicit user action as stdio subprocesses, SSE updates with replay, permission queue UI, fs read/write + terminal restricted to project root (`.env*` refused, symlink guard), env allowlist, crash surfacing. Mock agent bundled for smoke tests.

## Consequences

Standard protocol, agent-agnostic UI. Sessions in-memory (die on API restart); real agents untested until CLIs/keys exist.

## Amendment (2026-12-29)

User-visible surface is the Agent panel (not Chat).
