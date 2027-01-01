# Agent requirements (`agent`) <!-- req:agent-0001 -->

Status: partial (PRD §5.8); open gaps: live model replies need a <!-- req:agent-0002 -->
provider key (the account's own in Keychain → Service keys, or the
host gateway's), and real coding-agent runs depend on the host's
installed CLIs and keys. Panel id `agent` in the
`PANEL_IDS` registry (`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope <!-- req:agent-0003 -->

Agent holds model conversations, ACP coding agents, and a pinned <!-- req:agent-0004 -->
Assistant conversation in one surface with a conversation sidebar.
The whole app API reaches these agents as MCP tools, so an agent
works with human-level control through the same API, permissions,
and confirmation gates as the UI.

## User-visible behaviour <!-- req:agent-0005 -->

- Models: AI SDK streaming chat over a LiteLLM gateway, with <!-- req:agent-0006 -->
  attachments, stop/regenerate/edit-last, a model picker plus
  free-text model entry, and XSS-safe markdown.
- [x] The model selector sizes to the selected model name up to a <!-- req:agent-0051 -->
  cap, its menu sizes to the longest entry, and the custom-model
  input is wide, with full names readable in tooltips when capped;
  gateway status is readable text beside the status dot when the
  gateway is unreachable and a status tooltip in both states, never
  colour alone.
- Coding agents: Claude Code/Codex/Gemini/Mock ACP presets spawned <!-- req:agent-0007 -->
  on action over stdio, streamed output with replay, and a
  permission queue.
- Assistant: a pinned conversation wired to the user's own assistant <!-- req:agent-0008 -->
  agent over the direct API (`assistant.pending`/`assistant.reply`
  over MCP, owner bearer; ADR-0040), as a general per-install mechanism.
- Context bus: typed context items from any panel (selection, file, <!-- req:agent-0009 -->
  diff, terminal, database, page, diagram, document, issue/PR) sent
  via menu, toolbar, keybinding, omnibar, palette, or @mentions to a
  model conversation, the Assistant, or a coding agent.

## API, data, and persistence <!-- req:agent-0010 -->

- Server procedures: the `agent` tRPC router (legacy alias `chat`), <!-- req:agent-0011 -->
  plus `acp`, `assistant`, `context`, and `mcp`; model and agent
  traffic runs on the server.
- Conversations and messages persist per account in Postgres <!-- req:agent-0012 -->
  (`conversations`, `chat_messages`) with a localStorage mirror;
  message sequence and read cursors are monotonic per conversation.

## Configuration <!-- req:agent-0013 -->

Preferences → Agent: `agent.*` (default model, system prompt, <!-- req:agent-0014 -->
temperature, send key, composer layout, message alignment, inline
assist). The Assistant display name is per-install
configuration; availability requires `DOCKFLOW_MCP_TOKEN`. Provider keys are per-account in
Keychain → Service keys (provider, base URL, default model;
encrypted per account, plan `service-keys.md`), with the host
LiteLLM gateway as the fallback route (PRD §6).

## Invariants and security <!-- req:agent-0015 -->

- ACP filesystem and terminal access is restricted to the project <!-- req:agent-0016 -->
  root with an environment allowlist; `.env` files stay refused.
- Context items carry canonical rendering and caps, with <!-- req:agent-0017 -->
  sensitive-content exclusion before anything reaches a model.
- MCP destructive and secret tools are two-step confirmation-gated; <!-- req:agent-0018 -->
  host/files/DB/secret procedures carry host-access gating.

## Verification <!-- req:agent-0019 -->

`.dev/scripts/context-bus-smoke.ts`, `.dev/scripts/mcp-smoke.ts`, <!-- req:agent-0020 -->
`.dev/scripts/client-smoke.ts`, and `bun run verify`; the Mock ACP agent
is the smoke-tested preset.

## Links <!-- req:agent-0021 -->

- [PRD §5.8](../PRD.md) <!-- req:agent-0022 -->
- Contracts: [context bus](context-bus.md), <!-- req:agent-0023 -->
  [MCP app API](mcp-app-api.md),
  [host access](host-access.md)
- Decisions: [0011 LiteLLM gateway](../decisions/0011-litellm-gateway.md), <!-- req:agent-0024 -->
  [0012 ACP agents](../decisions/0012-acp-agents.md),
  [0040 Assistant direct API](../decisions/0040-assistant-direct-api.md),
  [0028 entire app API as MCP](../decisions/0028-entire-app-api-as-mcp.md),
  [0030 context bus / create-PR loop](../decisions/0030-context-bus-create-pr-loop.md)

## Plan-converted requirements (2026-12-30) <!-- req:agent-0025 -->

Converted from former plan `context-bus.md` (slices 1-5 <!-- req:agent-0026 -->
implemented 2026-12-27, ADR-0030) and `.agents/requirements/mcp-app-api.md`
(slices 1-5). Summary behaviour above; below is the contract residue.

### Context bus <!-- req:agent-0027 -->

- [x] Context item is the unit that travels <!-- req:agent-0028 -->
  (`packages/client/src/lib/context-bus.ts` types + client registry,
  `packages/server/src/context-bus.ts` validation + rendering): one
  item per thing sent; a send carries one or more items plus the
  user's message. Kinds: `selection`, `file`, `diff`, `terminal`,
  `db-result`, `db-schema`, `page`, `issue`, `pull-request`,
  `image`, `text`. Shape: `id` (uuid, stable across resend), `kind`,
  `label` (chip label), `source { panelId, targetType }`, optional
  `ref { path, range, url, repo, number, commit }`, `body`,
  optional `language`, `truncated { originalBytes, keptBytes }`,
  `capturedAt`.
- [x] Bodies cap at 64 KiB per item and 256 KiB per send; truncation <!-- req:agent-0029 -->
  keeps head + tail with an explicit marker line and sets
  `truncated`. `ref` is the durable pointer; `body` is the snapshot.
  A `file` @mention carries `ref.path` and an empty body; the server
  hydrates at send time from the workspace (`.env*` and keychain
  material always excluded by the workspace-path guards).
- [x] Sensitive sources are excluded at capture: keychain items, <!-- req:agent-0030 -->
  `.env*` contents, clipboard items flagged sensitive, and browser
  pages on keychain-autofill origins produce no context item and the
  menu entry explains why in its tooltip. The server re-enforces
  caps and exclusions.
- [x] Items render to one canonical markdown block per item (header <!-- req:agent-0031 -->
  with label + ref, fenced body) in `renderContextItems()` on the
  server; Chat chip preview, Assistant message text, and ACP prompt
  use that exact rendering.
- [x] Producers register like context actions <!-- req:agent-0032 -->
  (`ContextProducer { targetTypes, capture }`,
  `useContextProducer`, `captureContext`). The global context menu
  gains a "Send to" submenu on every served target; the global
  toolbar gains the same action for the focused target; keybinding
  `mod+shift+a` (rebindable) sends the focused target. One path,
  three doors. Coverage: editor selection/file/diagnostics, files
  file/folder (tree listing + count), Source Control change/staged/
  commit/branch diffs, terminal selection and recent output (last
  200 lines, last command marked), database query + result page
  (rows capped 100, values 200 chars) and schema/DDL, browser page
  URL + title + extracted text or selection, diagram Mermaid source
  + node/edge summary and PNG `image` on request, document selection <!-- req:agent-0033 -->
  and whole document as markdown, GitHub issue/PR, chat message <!-- req:agent-0034 -->
  re-send. Capture runs client-side for client state and server-side
  via `context.capture` for server state.
- [x] Composer: "Send to" opens the Chat composer with context chips <!-- req:agent-0035 -->
  (label, kind icon, remove, expand-to-preview with the exact
  rendered markdown); destination is current conversation, new Chat
  conversation (model picker), Assistant, or an ACP agent (existing
  or new session); destination defaults to last used, Assistant
  first when the Assistant is available. `@` opens file mention search;
  `@selection`, `@diff`, `@terminal`, `@page` insert the focused
  equivalents. Chips persist in the sent message as a `data-context`
  part; re-sending reuses items verbatim. No new tables; composer
  draft chips persist in localStorage per account. Settings:
  `chat.contextDestination`, `chat.contextBodyCapKiB` (default 64),
  `chat.sendContextShortcut` through the keybinding registry;
  "Send to" placement follows context-menu customisation. EN/CS/SK.
- [x] `context.send` is the single entry (destination chat / <!-- req:agent-0036 -->
  assistant / acp, message, items): server validates, hydrates
  @mentions, enforces caps/exclusions, renders canonical markdown,
  appends the user message (text + `data-context` parts), then
  dispatches — chat via `POST /api/chat` streaming with context
  prepended; assistant via the persisted conversation (the user
  message carries instruction + rendered context; the assistant
  reads `assistant.pending` and replies with `assistant.reply`); acp via
  `acp.prompt` with rendered context as prefix and ACP resource-link
  blocks for `ref.path` files when the agent advertises support.
  Ownership stays owner-scoped; Assistant keeps the owner-only
  gate; ACP keeps workspace-root restrictions. Failures are
  typed errors (`context-too-large`, `sensitive-source`,
  `destination-unavailable`) as toasts with the chip set preserved
  for retry.
- [x] Create-PR loop in Source Control: current branch card (name, <!-- req:agent-0037 -->
  ahead/behind, upstream, PR state via
  `integrations.githubBranchPullRequest` — ambient card + 60s poll,
  GitHub not connected is typed `unavailable`, never a 412, polling
  stops while unavailable); "Create pull request" dialog (base
  picker defaulting to repo default branch, title/body prefilled,
  "Draft with Assistant/agent" through the context bus, draft
  toggle, labels/reviewers when scopes allow, push-first checkbox
  default on) via `integrations.githubCreatePullRequest` (dryRun
  supported) and `integrations.githubRepoMeta`; branch from issue
  (name prefilled `issue-<n>-<slug>`, from default branch, issue
  offered as context item in the same dialog); PR checks with
  failing names linking out and "Send failing checks to agent";
  per-hunk review via `git.hunks` / `git.applyHunk`
  (accept|reject), `git.pushBranch`, `git.branchCommits`,
  `context.capture` branch-diff. Repo identity resolves from the
  workspace `origin` remote; a non-GitHub or missing remote hides
  the GitHub section and the action explains itself in its tooltip.
- Verification: `.dev/scripts/context-bus-smoke.ts` (validation, <!-- req:agent-0038 -->
  caps/truncation, sensitive exclusion, canonical rendering,
  @mention hydration, send to each destination against mock ACP), headless flows, `bun run verify`. No new
  dependencies.

### MCP app API <!-- req:agent-0039 -->

Principle: the MCP server is a projection of the one tRPC API, not a <!-- req:agent-0040 -->
second API. Every procedure becomes a tool generated by introspecting
`appRouter` at startup, with its own zod input schema; client-only
actions become UI-intent tools; state becomes resources; recurring
workflows become prompts. Chat, ACP agents and Assistant consume the
same surface: one capability/permission model for humans and agents.

- [x] Dependency: `@modelcontextprotocol/server` (official SDK v2 <!-- req:agent-0041 -->
  split), already in the tree transitively, promoted to a direct
  dependency. `McpServer`, `createMcpHandler` (modern + legacy
  protocol eras, stateless per-request), `InMemoryTransport` for
  smoke tests.
- [x] Transport + auth: `POST /api/mcp` (Streamable HTTP, legacy <!-- req:agent-0042 -->
  stateless fallback), body capped at 64 MB like tRPC.
  Authentication is the Better Auth session cookie, or
  `Authorization: Bearer <DOCKFLOW_MCP_TOKEN>` (env, unset =
  disabled) acting as the owner account for headless agents
  (including the Assistant, ADR-0040). Unauthenticated requests
  get 401 before any MCP handling. Every tool call runs with a tRPC
  caller built from that session: owner-scoping, protected
  procedures and per-account data behave identically to the UI. The
  `mcp.*` tRPC router (UI-command polling) is the one exclusion from
  tool generation. OAuth grants are in [auth.md](auth.md); per-user
  tokens in [database.md](database.md) §22.
- [x] Tools: naming `dockflow_<procedure path with dots as <!-- req:agent-0043 -->
  underscores>`; description states tRPC path, query vs mutation,
  gate class; queries carry `readOnlyHint`, destructive-class tools
  `destructiveHint`. Input is the procedure's own zod input
  flattened when an object, plus reserved optional `_confirm` and,
  on mutations, `_idempotencyKey`; non-object inputs wrap as
  `{ value }`; no-input procedures take `{}`. Input is validated by
  the procedure's schema again inside tRPC. Output is JSON text +
  `structuredContent` for plain objects; results over 256 KiB are
  truncated with an explicit marker.
- [x] Idempotency: a mutation with `_idempotencyKey` claims the key <!-- req:agent-0044 -->
  per workspace + account after the confirmation gate, executes once
  and stores its result; an identical retry returns the stored
  result without re-executing (and without a second audit row); key
  reuse for a different call is a conflict; a concurrent duplicate
  refuses while the first is in flight. The same mechanism serves
  the tRPC HTTP surface via the `Idempotency-Key` header.
  Secret-bearing tools (`keychain.*`/`githubAuth.*`/`clipboard.*`)
  refuse keys. Replay window `DOCKFLOW_IDEMPOTENCY_TTL_HOURS`
  (default 24 h), swept by DB maintenance.
- [x] UI-intent tools: `dockflow_ui_open_panel`, <!-- req:agent-0045 -->
  `dockflow_ui_run_command`, `dockflow_ui_run_toolbar_action`,
  `dockflow_ui_list_panels`, `dockflow_ui_pending`. UI commands queue
  per user in server memory (cap 50, 10-minute TTL); the client
  polls `mcp.pendingUiCommands` and acks after executing. A command
  with no client connected expires; the tool result says `queued`,
  never a fake `done`.
- [x] Confirmation gates: `read` queries and `write` mutations run <!-- req:agent-0046 -->
  immediately; `gated` tools (name matches
  delete/remove/drop/truncate/purge/clear/revoke/disconnect/destroy/
  wipe/reset, or under `keychain.*` / `githubAuth.*`, or
  `clipboard.*` mutations) are two-step: a call without `_confirm`
  executes nothing and returns `{ confirmationRequired: true,
  confirmToken, summary, expiresAt }`; the token is single-use,
  expires in 5 minutes, bound to (user, tool, exact input hash) in
  server memory; re-calling the identical tool+input with the token
  executes; any input change invalidates it. Agents surface the
  summary to the human and only confirm after approval. Secret
  hygiene: keychain procedures handle ciphertext + metadata only
  server-side, GitHub tokens never leave the server in results,
  `.env*` / `data/` protections apply unchanged.
- [x] Resources, read through the same session-scoped caller: <!-- req:agent-0047 -->
  `dockflow://state/me`, `dockflow://state/setup`,
  `dockflow://state/settings`, `dockflow://state/layout`,
  `dockflow://state/active-repo`, `dockflow://state/panels`,
  `dockflow://state/tools` (name, path, class index).
- [x] Prompts: `dockflow_assist { goal }`, <!-- req:agent-0048 -->
  `dockflow_review_changes`, `dockflow_explore_repo { repo? }`,
  `dockflow_daily_brief`.
- [x] Consumers: Chat gets two meta-tools over the same registry <!-- req:agent-0049 -->
  (`dockflow_search_tools`, `dockflow_call`, gates included); ACP
  `session/new` receives `mcpServers` with the bearer header when
  `DOCKFLOW_MCP_TOKEN` is set, empty list without a token; Assistant
  bridge payloads carry `mcp: { url, auth: 'bearer
  DOCKFLOW_MCP_TOKEN' }`, the token itself never in the payload.
- Verification: `.dev/scripts/mcp-smoke.ts` builds the registry from <!-- req:agent-0050 -->
  the real router and asserts tool coverage (every procedure except
  `mcp.*`), schema flattening, gate two-step (blocked, token,
  executes, replay rejected, input-change rejected), UI queue
  enqueue/ack/expiry, and a full MCP round-trip over
  `InMemoryTransport`; wired into `bun run verify`.
