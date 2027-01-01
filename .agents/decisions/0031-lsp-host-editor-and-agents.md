# ADR-0031: One server-side LSP host for editor and agents

Status: Accepted 2026-12-27 (the maintainer approved native MonacoLspClient +
`vscode-languageserver-protocol` types; slice 0+1 building).
Contract: `.agents/requirements/lsp.md`.

## Decision

Language intelligence comes from real language servers speaking LSP,
hosted by one server-side LSP host (`packages/server/src/lsp/`): one process
per (user, host, workspace root, server), spawned locally or over
SSH on the selected host (.agents/requirements/ssh-hosts.md), shared by every
client.

- The editor connects through Monaco's native LSP client
  (`monaco.lsp.MonacoLspClient`, in the installed monaco-editor
  0.58.0) over a WebSocket JSON-RPC proxy; the host performs
  `initialize` once per process, owns the open-document registry and
  diagnostics cache (push + pull), brokers `workspace/applyEdit`,
  and answers `workspace/configuration` from settings.
- Agents use the same host through `lsp.*` tRPC procedures
  auto-projected as MCP tools (ADR-0028): diagnostics, hover,
  definition, references, symbols, completion, rename, code actions,
  formatting, hierarchies. Same processes, same buffers, same
  permissions and confirmation gates as the human editor.
- Servers come from a declarative registry (languages, root markers,
  command candidates, pinned install recipes, default settings);
  resolution is workspace-local → Dockflow-managed install → PATH.
  Installs and first runs in a workspace are explicit and
  host-access gated — a language server is code execution.
- TypeScript is served by the project's own compiler: `tsc --lsp`
  for TypeScript ≥ 7 (which dropped `tsserver.js`), 
  `typescript-language-server` for ≤ 6, chosen per workspace.

## Consequences

- Editor and agents can never disagree about diagnostics or symbol
  locations; the edit → diagnostics → fix loop works with no editor
  open.
- No new editor dependency; one small types dependency
  (`vscode-languageserver-protocol`) for the server host, framing
  hand-rolled. `monaco-languageclient`/VS Code API emulation is
  rejected: version-locked, heavy, fights Dockflow theming.
- Monaco's built-in language workers become fallback-only where a
  real server is active.
- Language servers are external pinned processes, never bundled;
  memory cost is one process per workspace+server with idle
  shutdown.
