---
title: Security requirements
status: implemented; companion browser extension is later direction
updated: 2026-12-29
---

# Security

Status: implemented. The guards, encryption, and trust boundaries
below are live (PRD §8); the companion browser extension that adds
real-origin isolation for proxied pages is later direction.

## Purpose

Dockflow exposes no public surface by default: reachability is the
operator's choice (for example a tailnet serve), gated by host login.
Secrets live in host configuration and the Keychain, and every guard
fails closed with honest, precise explanations where the user meets a
hard wall.

## Behaviour and interfaces

- Path and SSRF guards are shared, never re-implemented per panel:
  `packages/server/src/workspace-path.ts` (requested and symlink-resolved
  targets) and `packages/server/src/upstream-url.ts` (per-hop SSRF policy) are
  the only implementations. The browser proxy refuses loopback and
  metadata addresses, and its transport and fetch routes are
  auth-gated.
- Caps before buffering: every server body read goes through
  `readBodyWithCap`; `fetchUpstream` is the one upstream fetch
  (manual redirects, per-hop SSRF guard, credentials stripped on
  origin change or downgrade, declared content-length refused
  pre-read); request bodies are capped at the edge and base64 is
  length-checked pre-decode.
- The keychain is zero-knowledge: client-side envelope crypto
  (Argon2id key-encryption key, wrapped vault key, per-item
  XChaCha20-Poly1305 with AAD binding), recovery key, auto-lock, and
  HIBP k-anonymity breach checks through a server proxy. The server
  stores ciphertext only; item metadata (title, username, URLs) is
  plaintext for search, a documented trade-off.
- The virtual passkey authenticator and autofill serve proxied pages
  behind a strict bridge trust boundary: registered-frame source
  binding, panel-read page identity, rpId/autofill host validation,
  confirmation before every secret release, and origin-pinned
  responses. Sensitive copies never enter clipboard history, and the
  clipboard clears after a keychain copy.
- Agent filesystem and terminal access are confined to the project
  root with an environment allowlist; coding-agent permissions run
  through a permission queue. MCP destructive and secret tools are
  two-step confirmation-gated (see
  [data-server-api.md](data-server-api.md)).

## Data and persistence

Database connection passwords and GitHub tokens are AES-256-GCM
encrypted at rest, with per-user `gh` configuration. Private browser
tabs are never persisted. App-internal tables and directories
(`data/`, `.git/`, `.postgres-data/`) stay unreachable through file,
document, git, and agent surfaces, with internal-table reveal
reserved to the machine-owner account; SQLite files are confined to
`data/`. Workspace invites, where used, are hashed single-use
expiring tokens that never grant owner.

## Configuration

`.env` holds server secrets only and `.env` files are refused by file
APIs (except `.env.example`) and by agent filesystem access; secrets
stay out of chat and out of the client bundle. Per-user API keys
belong in the Keychain, encrypted per user. Wisp-js proxy options
stay fixed strict, and `database.showInternalTables` is the owner-only
reveal for built-in internal tables.

## Invariants and security

- Fail-closed, no silent no-ops: a guard that cannot prove safety
  refuses, with the mechanism and the available workaround explained
  in the product.
- Host-touching surfaces require the host-access flag, read fresh on
  every gated call (see [auth.md](auth.md)); session gating covers
  every surface including WebSockets.
- The SQL console is read-only by default with single-statement
  engine enforcement on every engine; terminal PTY environments are
  allowlists.
- Hard walls (DRM, antibot defences, platform sign-in requirements,
  hardware attestation) are stated precisely where the user meets
  them; DRM content plays through licensed paths.

## Verification

`.dev/scripts/security-smoke.ts` and `.dev/scripts/streaming-caps-smoke.ts` run
in `bun run verify` alongside unit tests for keychain crypto and the
bridge boundary. A guard change lands with a regression test asserting
the exact positive result — the set kept, the redacted output, the
specific error raised.

## Links

- Product: [PRD §8](../../PRD.md); rules: [AGENTS.md](../../AGENTS.md);
  work list: [PLAN.md](../../PLAN.md); disclosure: [SECURITY.md](../../../SECURITY.md)
- Decisions: [ADR-0015 keychain crypto](../decisions/0015-keychain-client-crypto-virtual-authenticator.md),
  [ADR-0014 Scramjet browser](../decisions/0014-scramjet-browser-deferred-extension.md),
  [ADR-0020 clipboard](../decisions/0020-clipboard-system.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plans: [browser-keychain-trust-boundary](../plans/browser-keychain-trust-boundary.md),
  [host-access](../plans/host-access.md),
  [database-design](../plans/database-design.md)
- Sibling contracts: [auth.md](auth.md),
  [data-server-api.md](data-server-api.md)
