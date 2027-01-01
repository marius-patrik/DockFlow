---
title: Data, server, and API requirements
status: implemented; database-foundations wiring is backlog
updated: 2026-12-29
# req:data-server-api-0001
---

# Data, server, and API <!-- req:data-server-api-0002 -->

Status: implemented. Plain PostgreSQL, per-account persistence, the <!-- req:data-server-api-0003 -->
tRPC API, and its MCP projection are live (PRD §6). The
database-foundations wiring (workspace tenancy, identity, search
projection) is backlog work after TODO zero, governed by the database
design contracts linked below.

## Purpose <!-- req:data-server-api-0004 -->

Everything through the server; the client is frontend only. Formula <!-- req:data-server-api-0005 -->
calculation, parsing/conversion/export, search, git, database, AI,
browser proxy, and heavy rendering run on the server, so the client
renders UI, sends edits, and receives results from any browser tab or
the Tauri shell. Self-hosting is primary: the server runs anywhere
its operator chooses.

## Behaviour and interfaces <!-- req:data-server-api-0006 -->

- Stack: Bun, React, TypeScript, Rsbuild, Dockview, Zustand, i18next, <!-- req:data-server-api-0007 -->
  Tailwind with shadcn components, Biome, tRPC with TanStack Query,
  Drizzle over plain PostgreSQL (never a hosted database service as a
  requirement), Tauri native shell in `apps/native/`.
- The tRPC app router is the one API. Every panel procedure is typed <!-- req:data-server-api-0008 -->
  end to end, session-gated, and host-gated where it touches the
  machine (see [auth.md](auth.md)).
- The entire API is exposed as MCP tools at `/api/mcp` by router <!-- req:data-server-api-0009 -->
  introspection, with UI-intent tools for panel/command/toolbar
  actions, state resources, and workflow prompts: a new procedure is
  an MCP tool in the same change that adds it. Model conversations
  consume the tools through search/call meta-tools, coding agents
  through `mcpServers`, and the Assistant directly (`assistant.pending`/`reply`).
  Agents get exactly human-level control through the same API,
  permissions, and confirmation gates; there is no bespoke
  per-feature AI plumbing.
- Heavy subsystems run server-side behind the API: the <!-- req:data-server-api-0010 -->
  language-server host, git, ripgrep search, document conversion,
  the Scramjet browser proxy, terminal PTYs over WebSocket, and
  coding agents over ACP with filesystem/terminal access confined to
  the project root.
- Exceptions by design: keychain vault crypto (zero-knowledge, <!-- req:data-server-api-0011 -->
  client-side) and UI state.

## Data and persistence <!-- req:data-server-api-0012 -->

- Data everywhere: everything persists in localStorage and Postgres <!-- req:data-server-api-0013 -->
  per account; the newer copy wins on sign-in. App tables live
  one-per-file in `packages/server/src/db/tables`, owner-scoped with foreign keys,
  jsonb payloads plus promoted columns, and UUIDv7 primary keys for
  new user-visible tables.
- Saves run through the revisioned save queue (Document, Diagram, <!-- req:data-server-api-0014 -->
  Preferences, Layout): single-flight, coalescing, delete tombstone,
  optimistic concurrency on whole-record saves, per-account mirrors
  with account-epoch guards, and a vault lock epoch.
- Bytes live on disk under `data/` with metadata in Postgres; the <!-- req:data-server-api-0015 -->
  embedded PostgreSQL cluster keeps its data in `.postgres-data/`.
  Schema changes ship through Drizzle; production migrations use
  generate + migrate with expand–contract changes.
- Per-user API keys (AI providers, media services) live in Keychain <!-- req:data-server-api-0016 -->
  → Service keys (`service_keys` table, encrypted per account,
  status-only API, plan `service-keys.md`); `.env` holds server
  secrets only, with env keys as host fallback where a service has
  one.

## Configuration <!-- req:data-server-api-0017 -->

The operator configures the host through `.env` (server secrets, <!-- req:data-server-api-0018 -->
provider keys, provider enablement, MCP bearer token) with
`.env.example` as the template; users configure behaviour through
Preferences (see [settings-theme.md](settings-theme.md)). Query
defaults are staleTime 30 s with no refetch-on-focus; live surfaces
opt in explicitly.

## Invariants and security <!-- req:data-server-api-0019 -->

- Server-authoritative: the server validates and owns every result; <!-- req:data-server-api-0020 -->
  the client echoes optimistically and reconciles diffs.
- MCP authentication is by session cookie or a host-configured bearer <!-- req:data-server-api-0021 -->
  token; destructive and secret tools are two-step
  confirmation-gated, and host-gated procedures refuse through the
  MCP caller exactly as through the UI.
- Caps before buffering: every server body read goes through <!-- req:data-server-api-0022 -->
  `readBodyWithCap`, and `fetchUpstream` is the one upstream fetch
  (see [security.md](security.md)).
- Interaction latency first: panels open instantly from <!-- req:data-server-api-0023 -->
  idle-prefetched chunks, heavy editors stay out of the initial
  bundle, dragging commits once on release, and performance is
  measured and reported with real numbers rather than budgets.

## Verification <!-- req:data-server-api-0024 -->

`bun run verify` runs unit tests, smoke tests (`.dev/scripts/*-smoke.ts`, <!-- req:data-server-api-0025 -->
the app in a container in CI), db audits (owner-scoped and FK-indexed
tables, migrations, UUIDv7), MCP and streaming-caps smokes, and e2e
flows. Health is `GET /api/health` locally and on the serving host.

## Links <!-- req:data-server-api-0026 -->

- Product: [PRD §3, §6, §9](../PRD.md); rules: <!-- req:data-server-api-0027 -->
  [AGENTS.md](../AGENTS.md); work list: GitHub issues
- Decisions: [ADR-0002 plain Postgres](../decisions/0002-plain-postgres-not-supabase.md), <!-- req:data-server-api-0028 -->
  [ADR-0005 tRPC](../decisions/0005-trpc-api.md),
  [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0027 async ownership](../decisions/0027-async-ownership-save-queue-account-epoch.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plans: [database-design](../plans/database-design.md), <!-- req:data-server-api-0029 -->
  [database-contracts](../plans/database-contracts.md),
  [mcp-app-api](../plans/mcp-app-api.md),
  [async-ownership](../requirements/async-ownership.md),
  [data-folder](../plans/data-folder.md)
- Requirements: [database.md](database.md) <!-- req:data-server-api-0030 -->
- Sibling contracts: [auth.md](auth.md), [security.md](security.md), <!-- req:data-server-api-0031 -->
  [shell.md](shell.md)

## Plan-converted requirements (2026-12-30) <!-- req:data-server-api-0032 -->

Converted from `.agents/plans/data-folder.md` (implemented) and the <!-- req:data-server-api-0033 -->
MCP projection residue of `.agents/plans/mcp-app-api.md` (full
contract in [agent.md](agent.md)).

### `.data/` folder and resource packs <!-- req:data-server-api-0034 -->

Decision: a `.data` folder holds resource packs — subfolders <!-- req:data-server-api-0035 -->
languages/layouts/profiles/icons (file + ui)/themes, files named per
pack, multiple options each.

- [x] `.data/resourcepacks/<pack>/` — one built-in resource pack per <!-- req:data-server-api-0036 -->
  profile (dockflow, vscode, claude, chatgpt, macos, windows,
  windows-xp, zed), tracked in git:
  - `languages/` — the pack's translations (translations belong in <!-- req:data-server-api-0037 -->
    resource packs; empty today, `.gitkeep`; EN/CS/SK stay in
    `packages/client/src/i18n/` until the language-pack migration in
    [i18n-help.md](i18n-help.md) moves them here).
  - `layouts/<pack>.json` — layout layer (`kind:'layout'`). <!-- req:data-server-api-0038 -->
  - `profiles/<pack>.json` — profile manifest <!-- req:data-server-api-0039 -->
    `{id,label,description,stack}`; context-menu, keybindings and
    video layers beside it as `profiles/<pack>-context-menu.json`,
    `profiles/<pack>-keybindings.json`, `profiles/<pack>-video.json`.
    The YAML profile layers (`profiles/profile.yaml`, `layout.yaml`,
    `color.yaml`, `context-menu.yaml`, `keybindings.yaml`,
    `file-icons.yaml`, `ui-icons.yaml`, `video.yaml`) ship beside
    them per [yaml.md](yaml.md).
  - `icons/file/<pack>.json` — file-icon layer (`kind:'file-icons'`). <!-- req:data-server-api-0040 -->
  - `icons/ui/<pack>.json` — UI-icon layer (`kind:'ui-icons'`). <!-- req:data-server-api-0041 -->
  - `themes/<pack>.json` — colour layer (`kind:'color'`). <!-- req:data-server-api-0042 -->
  - Files are named per pack. `<pack>.json` is the default option in <!-- req:data-server-api-0043 -->
    each subfolder; a pack ships further options as
    `<pack>-<option>.json` beside it (multiple options each), wired
    in `packages/client/src/lib/theme-stack.ts` when a surface offers
    the choice.
- [x] `.data/user-profiles/<userId>/<id>/` — server mirror of an <!-- req:data-server-api-0044 -->
  account's user profiles (`packages/server/src/profiles.ts`),
  gitignored runtime data, kept apart from the shipped packs so a
  user id can never collide with or overwrite a built-in pack; the
  settings record (Postgres, per account) stays the sync source of
  truth.
- [x] Layer kinds, manifest shape, resolution order, lazy loading of <!-- req:data-server-api-0045 -->
  non-default packs and settings semantics are unchanged by the
  on-disk layout; every code, script, test and current-doc reference
  points at the current paths; historical changelog entries keep the
  path that was true then.
- [ ] One canonical on-disk form per layer: the per-kind JSON layer <!-- req:data-server-api-0046 -->
  files and the YAML profile layers currently coexist in each pack
  (code check 2026-12-30); which form survives, and whether packs
  move to root `resourcepacks/` packages
  ([multipackage.md](multipackage.md)), is the open remainder —
  recorded, not decided here. Owner: multipackage programme #319
  (pack move #1066; assigned 2026-12-31).
- `.data/plugins/` holds runtime drop-in plugins <!-- req:data-server-api-0047 -->
  ([cordis.md](cordis.md)); `.data/plugin-runtime/<id>/` holds their
  per-fingerprint import snapshots. Durable plugin data lives
  outside the plugin folder.
