---
title: Problems requirements
status: implemented
updated: 2026-12-29
---

# Problems

Status: implemented (PRD §5.21, done). Diagnostics from the shared
language-server host render in one panel with click-to-locate,
verified in the live client. Remaining LSP depth (trust prompt,
user-defined servers, multi-server sessions, per-server settings
schemas) is listed as excluded future remainder in
[`lsp.md`](lsp.md), not in this panel's contract.

## Purpose

The `problems` panel is the single readout of everything wrong in the
workspace — every diagnostic from the language-server host and other
producers, grouped by file — so the user and agents act on the same
list the editor shows.

## Behaviour and interfaces

- Diagnostics group by file with severity icons (error, warning,
  info, hint), a severity filter (all / error / warning), and text
  search over path and message. Selecting a diagnostic opens the file
  in the editor at its location with a line reveal.
- The panel refreshes on an interval and on demand; the toolbar
  carries refresh, the filter submenu, and the total count as a status
  contribution. Search drives the omnibar contribution, with the app
  search input shown per `general.appSearchInputs`. EN/CS/SK
  throughout.
- Signed-out, loading, and error states use the shared panel-state
  components with retry.

## API, data and persistence

- Data comes from tRPC `lsp.diagnostics` — the same procedure agents
  call as an MCP tool (ADR-0028) — served by the one server-side LSP
  host (`packages/server/src/lsp/`): one process per (user, host, workspace
  root, server), owning the open-document registry and the diagnostics
  cache (push and pull). The panel holds no diagnostic state of its
  own; filter and search are transient view state.
- The tier-1 registry holds 16 servers (TypeScript, Biome, ESLint,
  JSON/HTML/CSS, Tailwind, Pyright, Ruff, rust-analyzer, gopls,
  clangd, YAML, Taplo, Bash, Marksman), resolved workspace-local, then
  managed pinned install, then bundled, then PATH. Preferences →
  Language Servers browses state/source/version, diagnostics totals,
  logs, explicit install, restart, and stop.

## Configuration

Language servers are configured in Preferences → Language Servers
(registry state, install, restart, stop) and through settings the
host answers as `workspace/configuration`. Panel behaviour follows
the shell settings (`general.appSearchInputs`, toolbar placement,
theme, density); there is no dedicated `problems` namespace in
`settings.yaml`.

## Invariants and security

- Editor, Problems panel, and agents read one diagnostics cache from
  one host, so they never disagree about what is wrong or where
  (ADR-0031).
- A language server is code execution: installs and first runs in a
  workspace are explicit and host-access gated, sessions are scoped
  per user and host, and `lsp.diagnostics` requires a session.
- Diagnostics render as text; messages from servers never inject
  markup into the panel.

## Verification

`.dev/scripts/lsp-smoke.ts` covers host spawn, diagnostics, and the
agent-facing procedures; `bun run verify` gates unit tests, format,
and UI screenshots. Live verification is the signed-in client with a
workspace open: diagnostics listed, filter and search narrowing,
click-to-locate landing on the diagnostic.

## Links

- Product: [PRD §5.21](../PRD.md), [PRD §5.2](../PRD.md) (code editor
  and LSP host)
- Decisions: [ADR-0031 LSP host](../decisions/0031-lsp-host-editor-and-agents.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md),
  [ADR-0008 omnibar](../decisions/0008-omnibar-contributions.md)
- Requirements: [lsp](lsp.md) (master contract)
- Plans: [ssh-hosts](../plans/ssh-hosts.md) (remote LSP spawn)
- Sibling contracts: [shell.md](shell.md), [terminal.md](terminal.md)
