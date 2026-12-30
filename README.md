# Dockflow

An ultracustomizable workbench for anyone: one shell, every app,
everything through the server. Dockflow is free software under
AGPL-3.0-only (see Licence below), built for self-hosting — the server
runs anywhere — for any owner, with the maintainer as first user. Form follows
function, and everything is configurable through general mechanisms.
Canonical docs: `.agents/AGENTS.md` (rules; also symlinked as
`CONTRIBUTING.md`), `.agents/PRD.md` (requirements + status),
`.agents/PLAN.md` (TODO/BACKLOG/DECISIONS work list; root `PLAN.md`
symlink), `.agents/notes/decisions/` (decisions), `.agents/notes/requirements/`
(implemented panel/system requirements and feature checklists),
`.agents/notes/plans/` (detailed future plan per system),
`.agents/notes/requests/` (verbatim asks), `.agents/templates/` (task brief template), `.agents/skills/` (skills),
`.agents/agents/` (agent definitions).

## Stack

- **Client:** Rsbuild + React 19 + TypeScript, packaged with Tauri 2
- **Package manager / API runtime:** Bun
- **API:** tRPC (`@trpc/server` fetch adapter on Bun) + TanStack Query client
- **Auth:** Better Auth (email + password and passkeys, Drizzle adapter on
  PostgreSQL, sessions gate the APIs and the terminal). GitHub connects
  with the `gh` CLI device flow (Connect GitHub in the account menu, no
  OAuth app needed, ADR-0018), an own OAuth app (enabled by
  `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` in `.env`), or a personal
  access token pasted into the connect dialog — GitHub sign-in
  supports all options.
  Google/Apple provider code enables when their OAuth credentials are set
  in `.env`, and configuring them is deferred (PLAN DECISIONS); OAuth
  callback URLs are
  `http://127.0.0.1:5173/api/auth/callback/<provider>` (Apple additionally
  uses a verified HTTPS domain).
- **Layout:** Dockview (`dockview-react`)
- **Graph:** React Flow (`@xyflow/react`) with Dagre auto-layout
- **Editor / terminal:** Monaco (`@monaco-editor/react`), xterm.js with a
  Bun PTY shell over WebSocket
- **Animation:** Motion (`motion/react`)
- **i18n:** i18next + react-i18next (EN / CS / SK in `packages/client/src/i18n/`;
  runtime-editable language packs — ICU MessageFormat, import/export,
  per-resource-pack wording — live in
  `packages/client/src/lib/language-pack/`, contract
  `.agents/notes/plans/language-pack-format.md`)
- **State:** Zustand
- **Database:** PostgreSQL + Drizzle ORM / drizzle-kit
- **Icons:** Lucide, Lucide Animated, Simple Icons, Codicons (CC-BY-4.0, Microsoft), Seti-UI icons (MIT)
- **Lists:** TanStack Virtual (`@tanstack/react-virtual`)
- **Styling / UI:** Tailwind CSS 4, shadcn/ui (Base UI, Nova style — the
  registry components in use live in `packages/client/src/components/ui`, re-addable via
  the shadcn CLI; `toast` and `field` are the Base UI forms)
- **Lint / format:** Biome (generated shadcn components are lint-exempt via
  an override in `biome.json`)

The UI is a unified shell around a Dockview workspace with split /
float-over-everything / maximise window management, a secondary panel
area and a secondary sidebar. The merged titlebar carries the omnibar
(Cmd/Ctrl+K palette) with the location selector and chevron after the
separator, then the global toolbar every app uses (an app gets its own
toolbar when the global toolbar is unplaced); the host selector lives in
the account menu, and app search inputs have their own preference
separate from the omnibar. Pinned apps live in the sidebar, a VS
Code-style activity bar, a floating dock or an edge dock. Stacking
themes and profile folders (Dockflow, VS Code, Claude, ChatGPT, macOS,
Windows, Windows XP, Zed) live in `.data/resourcepacks/<pack>/` and
layer layout/colour/icon/context-menu YAML; the context menu is fully
customisable per target. The workspace starts empty; layouts persist in
Zustand + localStorage and sync to PostgreSQL per account. Appearance
owns every appearance setting and Preferences holds the rest, with one
setting/token applied on every surface.
Panels: Explorer, Source Control (git), Repository (Octokit via
device-flow login), Diagram (interactive React Flow + Mermaid),
Database (Postgres/MySQL/SQLite), Agent (LiteLLM gateway, ACP agents,
assistant bridge), Browser (Scramjet proxy), Keychain (client-side
vault, virtual passkey authenticator), Document (Tiptap + Typst +
pandoc, with code and PDF modes), Image, Slide, Sheet, Vector, Terminal
(xterm.js WebGL + Bun PTY), Problems, Remote, 3D, PCB, CAD, Music,
Video, Preferences, Appearance, Layout editor. The Cordis plugin
system is approved and landing as strangler extraction: the facade
lives in `packages/lib/src/plugin/` (`cordis` exact-pinned there
only), diagram/document/layout/sheet already extract to `plugins/*`,
and the remaining per-app extractions plus runtime `.data` drop-ins
are the next actions in `.agents/PLAN.md` (contract
`.agents/notes/plans/cordis-plugin-system.md`).
A @parcel/watcher WebSocket (`/api/watch`) pushes file changes so the
explorer and git status refresh live. File/git/layout APIs are
auth-gated and path-safe, and `.env` files stay server-side.

## Run everything

```sh
bun install
cp .env.example .env
bun run db:embedded   # real PostgreSQL from node_modules, no Docker needed
bun run db:push       # create tables from packages/client/src/db/schema.ts via Drizzle
bun run server        # Bun API: /api/auth, tRPC at /api/trpc, terminal WS at /api/terminal
bun run dev           # Rsbuild dev server on http://127.0.0.1:5173 with HMR
```

The Rsbuild dev server proxies `/api/*` (including WebSockets) to the Bun
API on port 3001.

Self-hosting as a systemd stack (api/db/dev/tunnel/LiteLLM units) on
any host: units are templates rendered from env vars by
`.dev/ops/ensure-stack.sh` — see `.dev/ops/README.md` for every variable and its
default, plus `BETTER_AUTH_URL` origin guidance. A live client can
serve from a configured host (`.dev/ops/host/`) over Tailscale and
auto-update to `dev`.

Database alternatives: `docker compose up -d` runs PostgreSQL 17 in Docker
instead of the embedded cluster. Data for the embedded cluster persists in
`./.postgres-data` (gitignored).

Useful database commands: `bun run db:generate`, `bun run db:migrate`,
`bun run db:studio`, and `bun run db:roles -- --check|--apply --write-env`
for the app non-owner RLS enforcement switch
(`DATABASE_RLS_ENFORCEMENT=warn|enforce|off`, default `warn`; see
`.dev/ops/README.md` § RLS enforcement).

## Tauri desktop app

```sh
bun run tauri:dev    # needs a Rust toolchain; runs `bun run dev` first
bun run tauri:build
```

The Tauri shell lives in `apps/native/` and points at the Rsbuild dev server
(`http://127.0.0.1:5173`) in development and `../../dist` in production.

## Quality checks

```sh
bun run verify       # full gate: docs, format, lint, typecheck, unit tests, build, smokes, headless checks
bun run preflight    # changed-files format/lint check before push
bun run typecheck
bun run lint         # Biome check
bun run format       # Biome check --write
bun run build        # production client build into dist/
```

## Preferences and Appearance (`settings.yaml`)

The Preferences and Appearance panels render their forms dynamically
from `settings.yaml` at the project root — edit that file (e.g. in the
Document panel's code mode) and the forms follow. Appearance sections
render in the Appearance panel and every other section in Preferences,
so each setting lives in exactly one place. Format:

```yaml
sections:
  - id: general
    title: General
    description: Optional section blurb
    fields:
      - key: general.language
        label: Language
        description: Optional field help
        type: select
        default: en
        options:
          - label: English
            value: en
```

Field `type` is one of `text`, `textarea`, `number`, `boolean`, `select`,
`multiselect`, `slider`, `color`, `date`, `password`. Optional per field:
`options` (select/multiselect), `min`/`max`/`step` (number/slider),
`placeholder`, `required`. Values are a flat `{ "section.field": value }`
record, validated with a zod schema built from the same file, and persisted
in localStorage instantly plus per-account in PostgreSQL (`user_settings`
table, `settings` tRPC router) when signed in; on sign-in the newer copy
wins. `general.language` applies to i18n immediately.

## Diagram panel

The Diagram panel is a full diagram editor (panel id `flow` for
saved-layout compat, Mermaid syntax): Monaco editor with
Mermaid syntax highlighting, live preview
with pan/zoom, templates (flowchart, sequence, class, ER, state, gantt,
pie, mindmap, gitGraph, journey), SVG/PNG export, and a diagram library.
Diagrams persist in localStorage and per-account in PostgreSQL (`diagrams`
table, `diagrams` tRPC router); local-only diagrams are imported to the
account on sign-in. `mermaid` and Monaco are dynamically imported after the
panel shell paints (skeleton / instantly-editable textarea meanwhile), so
opening is instant.

## Agent, LiteLLM gateway, ACP agents, assistant bridge

The Agent panel talks to three backends, all behind the session-gated
API:

- **Models (LiteLLM gateway).** A local [LiteLLM](https://docs.litellm.ai)
  proxy (`.dev/ops/litellm/config.yaml`, Python venv in `.venv-litellm/`,
  `dockflow-litellm` systemd unit) serves every provider as one
  OpenAI-compatible API on `http://127.0.0.1:4000/v1`. The browser never
  sees provider keys or the gateway master key: `POST /api/chat` (AI SDK UI
  message stream) and the `chat` tRPC router proxy server-side.
  `chat.models` reports `{gateway: 'up'|'down', models}`. Provider keys
  come from the server environment: add any of `OPENAI_API_KEY`,
  `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` (or point
  `OLLAMA_API_BASE` at a local Ollama) in `.env`, then
  `systemctl restart dockflow-litellm`. `LITELLM_MASTER_KEY` is required
  (generate with `openssl rand -hex 32`, prefix `sk-`);
  `LITELLM_DEFAULT_MODEL` optionally names the fallback model. Edit
  `.dev/ops/litellm/config.yaml` to add/rename models. Conversations and
  messages persist per user (`conversations` / `chat_messages` tables,
  `chat.conversations` / `chat.messages` routers; `kind` is
  `chat` | `acp` | `percy`, the legacy assistant-bridge kind).
- **Coding agents (ACP).** The `acp` tRPC router spawns
  [Agent Client Protocol](https://agentclientprotocol.com) agents as stdio
  subprocesses on explicit user action only: Claude Code
  (`claude-code-acp`, from `@zed-industries/claude-code-acp`), Codex
  (`codex-acp`, from `@zed-industries/codex-acp`), Gemini CLI
  (`gemini --experimental-acp`), and a bundled mock agent
  (`packages/server/src/acp/mock-agent.ts`, no keys needed — good for testing).
  Commands resolve on PATH; override with `ACP_CLAUDE_CODE_COMMAND` /
  `ACP_CODEX_COMMAND` / `ACP_GEMINI_COMMAND`. Agents get an allowlisted env
  (`PATH`, `HOME`, plus `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` /
  `GEMINI_API_KEY` when set) and client capabilities for fs read/write and
  terminals, both restricted to the project root with `.env*` refused
  (same rules as the file explorer). Permission requests queue to the UI;
  updates stream over SSE at `GET /api/acp/events?sessionId=`.
- **Assistant bridge.** Talk to the owner's assistant agent through a
  file mailbox (`ASSISTANT_BRIDGE_DIR` in `.env` sets the directory).
  Owner-only: `ASSISTANT_BRIDGE_EMAIL` in `.env`, else the first
  registered user; legacy `PERCY_BRIDGE_*` names still work. Protocol
  for both sides: `.dev/ops/assistant-bridge.md`.

Setup: `bun run db:push` (creates the conversation tables), make sure
`LITELLM_MASTER_KEY` is in `.env`, and run `.dev/ops/ensure-stack.sh` (installs
and starts `dockflow-litellm` alongside the other units; the venv is
created with `python3 -m venv .venv-litellm && .venv-litellm/bin/pip install 'litellm[proxy]'`).

## Contributing

`dev` is the integration branch and integrates by direct-push batches;
`main` is promoted from `dev` on demand. External contributions come
through pull requests into `dev` and merge with the maintainer's approval —
branch off `origin/dev`, keep the change scoped to one concern, and
open the PR against `dev`. The pull request template
(`.github/pull_request_template.md`) asks for the summary, scope, risk
tier, and exact verification run. Use the issue templates
(`.github/ISSUE_TEMPLATE/`) for bug reports, feature requests, and
questions; secrets, tokens and `.env` values stay out of issues and
pull requests.

Before opening a PR:

```sh
bun install
bun run typecheck
bun test ./.dev/tests/unit/<touched-area>.test.ts   # targeted tests
bun run lint                                 # Biome
```

`bun run verify` is the full gate (docs, format, lint, typecheck, unit
tests, build, smokes, headless checks) and CI requires defect counts at
zero; size and latency measurements report real numbers. For UI
changes, attach a screenshot or say plainly that the change is not
verified in the live app — headless checks alone are not UI
acceptance. Update the owning row in the canonical `.agents/PLAN.md`
(TODO/BACKLOG/DECISIONS sections, root `PLAN.md` symlink) in the same change when
a slice lands or its status changes. Binding repo rules live in
`.agents/AGENTS.md` (also symlinked as `CONTRIBUTING.md`); never commit
secrets or `.env` values.

Security reports: see `SECURITY.md` for private reporting.

## Licence

Dockflow is free software licensed under the GNU Affero General
Public License v3.0 only (AGPL-3.0-only). See [`LICENSE`](LICENSE)
for the full text. In short: you may use, study, modify and share
Dockflow, but distributed modifications — and modified versions
offered to users over a network — must make their complete source
available under the same licence.
