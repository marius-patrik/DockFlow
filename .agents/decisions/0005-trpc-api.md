# ADR-0005: tRPC + TanStack Query API layer

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Client and Bun server are both TypeScript; the API surface is large (files, git, DB, chat, browser, keychain, …) and changes fast.

## Decision

tRPC 11 (fetch adapter on Bun) + TanStack Query client; owner-scoped procedures; plain HTTP/WS only where tRPC doesn't fit (chat streaming, terminal WS, ACP SSE, browser transport/wisp, Assistant bridge polling).

## Consequences

End-to-end types, no schema drift; non-tRPC endpoints must re-implement auth gating carefully (401 for anonymous is smoke-tested).
