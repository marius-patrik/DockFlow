# ADR-0011: LiteLLM gateway for model providers

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Chat must support any provider (OpenAI/Anthropic/Gemini/OpenRouter/Ollama…) without per-provider client code or keys in the browser.

## Decision

LiteLLM proxy (`litellm[proxy]`, systemd `dockflow-litellm`, 127.0.0.1:4000, `.dev/ops/litellm/config.yaml`, keys via env, master key in `.env`) exposes one OpenAI-compatible API; server `POST /api/chat` uses AI SDK `streamText` + openai-compatible provider. Gateway starts with zero provider keys; UI explains how to add one.

## Consequences

Provider-agnostic chat; another service to keep alive (watchdog covers it). Startup traps fixed in unit (DATABASE_URL hijack, httpx IPv6 NO_PROXY). Token-usage footer likely never shows.

## Amendment (2026-12-29)

User-visible surface is the Agent panel (not Chat).
