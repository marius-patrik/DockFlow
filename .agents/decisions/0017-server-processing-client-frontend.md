# ADR-0017: Everything through the server; client frontend only

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Sheet/Slide stack discussion generalised: the maintainer ruled the entire app follows it — 'all the processing should happen on the server the client should be frontend only… this goes for the entire app'.

## Decision

Formula calc, parsing/conversion/export, search, git, DB, AI, browser proxy, heavy rendering run server-side; client renders UI, sends edits, receives results/diffs (optimistic echo + debounced sync + websocket diffs for latency). Exceptions by design: keychain vault crypto (zero-knowledge, ADR-0015) and UI state.

## Consequences

Thin client can run anywhere (browser/Tauri/remote); server is the single place to optimise/secure. Latency-sensitive interactions need optimistic UI + reconciliation; existing client-side processing is debt to move.
