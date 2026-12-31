---
title: Problems requirements
status: implemented
updated: 2026-12-29
# req:problems-0001
---

# Problems <!-- req:problems-0002 -->

Status: implemented (PRD §5.21, done). Diagnostics from the shared <!-- req:problems-0003 -->
language-server host render in one panel with click-to-locate,
verified in the live client. Remaining LSP depth (trust prompt,
user-defined servers, multi-server sessions, per-server settings
schemas) is listed as excluded future remainder in
[`lsp.md`](lsp.md), not in this panel's contract.

## Purpose <!-- req:problems-0004 -->

The `problems` panel is the single readout of everything wrong in the <!-- req:problems-0005 -->
workspace — every diagnostic from the language-server host and other
producers, grouped by file — so the user and agents act on the same
list the editor shows.

## Behaviour and interfaces <!-- req:problems-0006 -->

- Diagnostics group by file with severity icons (error, warning, <!-- req:problems-0007 -->
  info, hint), a severity filter (all / error / warning), and text
  search over path and message. Selecting a diagnostic opens the file
  in the editor at its location with a line reveal.
- The panel refreshes on an interval and on demand; the toolbar <!-- req:problems-0008 -->
  carries refresh, the filter submenu, and the total count as a status
  contribution. Search drives the omnibar contribution, with the app
  search input shown per `general.appSearchInputs`. EN/CS/SK
  throughout.
- Signed-out, loading, and error states use the shared panel-state <!-- req:problems-0009 -->
  components with retry.

## API, data and persistence <!-- req:problems-0010 -->

- Data comes from tRPC `lsp.diagnostics` — the same procedure agents <!-- req:problems-0011 -->
  call as an MCP tool (ADR-0028) — served by the one server-side LSP
  host (`packages/server/src/lsp/`): one process per (user, host, workspace
  root, server), owning the open-document registry and the diagnostics
  cache (push and pull). The panel holds no diagnostic state of its
  own; filter and search are transient view state.
- The tier-1 registry holds 16 servers (TypeScript, Biome, ESLint, <!-- req:problems-0012 -->
  JSON/HTML/CSS, Tailwind, Pyright, Ruff, rust-analyzer, gopls,
  clangd, YAML, Taplo, Bash, Marksman), resolved workspace-local, then
  managed pinned install, then bundled, then PATH. Preferences →
  Language Servers browses state/source/version, diagnostics totals,
  logs, explicit install, restart, and stop.

## Configuration <!-- req:problems-0013 -->

Language servers are configured in Preferences → Language Servers <!-- req:problems-0014 -->
(registry state, install, restart, stop) and through settings the
host answers as `workspace/configuration`. Panel behaviour follows
the shell settings (`general.appSearchInputs`, toolbar placement,
theme, density); there is no dedicated `problems` namespace in
`settings.yaml`.

## Invariants and security <!-- req:problems-0015 -->

- Editor, Problems panel, and agents read one diagnostics cache from <!-- req:problems-0016 -->
  one host, so they never disagree about what is wrong or where
  (ADR-0031).
- A language server is code execution: installs and first runs in a <!-- req:problems-0017 -->
  workspace are explicit and host-access gated, sessions are scoped
  per user and host, and `lsp.diagnostics` requires a session.
- Diagnostics render as text; messages from servers never inject <!-- req:problems-0018 -->
  markup into the panel.

## Verification <!-- req:problems-0019 -->

`.dev/scripts/lsp-smoke.ts` covers host spawn, diagnostics, and the <!-- req:problems-0020 -->
agent-facing procedures; `bun run verify` gates unit tests, format,
and UI screenshots. Live verification is the signed-in client with a
workspace open: diagnostics listed, filter and search narrowing,
click-to-locate landing on the diagnostic.

## Links <!-- req:problems-0021 -->

- Product: [PRD §5.21](../PRD.md), [PRD §5.2](../PRD.md) (code editor <!-- req:problems-0022 -->
  and LSP host)
- Decisions: [ADR-0031 LSP host](../decisions/0031-lsp-host-editor-and-agents.md), <!-- req:problems-0023 -->
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md),
  [ADR-0008 omnibar](../decisions/0008-omnibar-contributions.md)
- Requirements: [lsp](lsp.md) (master contract) <!-- req:problems-0024 -->
- Plans: [ssh-hosts](../plans/ssh-hosts.md) (remote LSP spawn) <!-- req:problems-0026 -->
- Sibling contracts: [shell.md](shell.md), [terminal.md](terminal.md) <!-- req:problems-0025 -->
