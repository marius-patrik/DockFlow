# Dockflow

An ultracustomizable workbench for anyone: one shell, every app,
everything through the server. Dockflow is the target product (not a
placeholder), free software under AGPL-3.0-only (see Licence below);
Patrik is its owner and first user. Canonical docs: `.agents/AGENTS.md` (rules; also symlinked as `CONTRIBUTING.md`), `.agents/PRD.md` (requirements + status),
`.agents/notes/adr/` (decisions), `.agents/notes/plans/` (plan + contract per system),
`.agents/notes/IMPROVEMENTS.md` (prioritised improvement proposals).

## Stack

- **Client:** Rsbuild + React 19 + TypeScript, packaged with Tauri 2
- **Package manager / API runtime:** Bun
- **API:** tRPC (`@trpc/server` fetch adapter on Bun) + TanStack Query client
- **Auth:** Better Auth (email + password plus GitHub/Google/Apple social
  sign-in when their OAuth credentials are set in `.env`, Drizzle adapter on
  PostgreSQL, sessions gate the APIs and the terminal). GitHub connects
  with the `gh` CLI device flow (Connect GitHub in the account menu, no
  OAuth app needed, ADR-0018). Google/Apple providers enable when their
  credentials are set; OAuth callback URLs are
  `http://127.0.0.1:5173/api/auth/callback/<provider>` (Apple additionally
  requires a verified HTTPS domain, so it cannot complete on localhost).
- **Layout:** Dockview (`dockview-react`)
- **Graph:** React Flow (`@xyflow/react`) with Dagre auto-layout
- **Editor / terminal:** Monaco (`@monaco-editor/react`), xterm.js with a
  Bun PTY shell over WebSocket
- **Animation:** Motion (`motion/react`)
- **i18n:** i18next + react-i18next (EN / CS / SK today in `src/i18n/`;
  translations move into resource packs —
  `.data/resourcepacks/<pack>/languages/` — per
  `.agents/notes/plans/language-pack-format.md`)
- **State:** Zustand
- **Database:** PostgreSQL + Drizzle ORM / drizzle-kit
- **Icons:** Lucide, Lucide Animated, Simple Icons, Codicons (CC-BY-4.0, Microsoft), Seti-UI icons (MIT)
- **Lists:** TanStack Virtual (`@tanstack/react-virtual`)
- **Styling / UI:** Tailwind CSS 4, shadcn/ui (Base UI, Nova style — the
  33 registry components in use live in `src/components/ui`, re-addable via
  the shadcn CLI; `toast` and `field` are the Base UI forms)
- **Lint / format:** Biome (generated shadcn components are lint-exempt via
  an override in `biome.json`)

The UI is a unified shell — sidebar, merged titlebar with the global
toolbar, status bar with the omnibar (Cmd/Ctrl+K palette) — around a
Dockview workspace with split / float-over-everything / maximise window
management, a secondary panel area and a secondary sidebar. Pinned apps
live in the sidebar, a VS Code-style activity bar, a floating dock or an
edge dock. Stacking themes and profile folders (Dockflow, VS Code, Claude,
ChatGPT, macOS, Windows, Windows XP, Zed) live in
`.data/resourcepacks/<pack>/` and layer layout/colour/icon/context-menu
YAML;
the context menu is fully customisable per target. The workspace starts
empty; layouts persist in Zustand + localStorage and sync to PostgreSQL
per account (unknown panels in old layouts are skipped).
Panels: Files, Source Control (git), GitHub (Octokit via device-flow
login), Code (Monaco), Diagram (interactive React Flow + Mermaid),
Database (Postgres/MySQL/SQLite), Chat (LiteLLM gateway, ACP agents,
assistant bridge; rename to Agent is decided and pending — code and
saved layouts still say Chat), Browser (Scramjet proxy), Keychain
(client-side vault, virtual passkey authenticator), Document (Tiptap +
Typst + pandoc, PDF merged in), Sheet, Slide, Image, Vector, CAD, PCB,
3D, Music, Video, Remote, Terminal (xterm.js WebGL + Bun PTY), Settings.
A top-level `plugins/` tree is plan-only: no plugin runtime ships yet.
A @parcel/watcher WebSocket (`/api/watch`) pushes file changes so the
explorer and git status refresh live. File/git/layout APIs are auth-gated and
path-safe (`.env` files are never exposed).

## Run everything

```sh
bun install
cp .env.example .env
bun run db:embedded   # real PostgreSQL from node_modules, no Docker needed
bun run db:push       # create tables from src/db/schema.ts via Drizzle
bun run server        # Bun API: /api/auth, tRPC at /api/trpc, terminal WS at /api/terminal
bun run dev           # Rsbuild dev server on http://127.0.0.1:5173 with HMR
```

The Rsbuild dev server proxies `/api/*` (including WebSockets) to the Bun
API on port 3001.

Running as a systemd stack (api/db/dev/tunnel/LiteLLM units), on this
host or any other: units are templates rendered from env vars by
`ops/ensure-stack.sh` — see `ops/README.md` for every variable and its
default, plus `BETTER_AUTH_URL` origin guidance.

Database alternatives: `docker compose up -d` runs PostgreSQL 17 in Docker
instead of the embedded cluster. Data for the embedded cluster persists in
`./.postgres-data` (gitignored).

Useful database commands: `bun run db:generate`, `bun run db:migrate`,
`bun run db:studio`.

## Tauri desktop app

```sh
bun run tauri:dev    # needs a Rust toolchain; runs `bun run dev` first
bun run tauri:build
```

The Tauri shell lives in `apps/native/` and points at the Rsbuild dev server
(`http://127.0.0.1:5173`) in development and `../dist` in production.

## Quality checks

```sh
bun run verify       # full gate: docs, format, lint, typecheck, build, smokes, budgets
bun run typecheck
bun run lint         # Biome check
bun run format       # Biome check --write
bun run build        # production client build into dist/
```

## Settings panel (`settings.yaml`)

The Settings panel renders its form dynamically from `settings.yaml` at the
project root — edit that file (e.g. in the Editor panel) and the form
follows. Format:

```json
{
  "sections": [
    {
      "id": "appearance",
      "title": "Appearance",
      "description": "Optional section blurb",
      "fields": [
        {
          "key": "appearance.theme",
          "label": "Theme",
          "description": "Optional field help",
          "type": "select",
          "default": "dark",
          "options": [{ "value": "dark", "label": "Dark" }]
        }
      ]
    }
  ]
}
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

The former Flow panel is a full diagram editor (panel id `flow` for
saved-layout compat, title "Diagram", Mermaid syntax): Monaco editor with
Mermaid syntax highlighting, live preview
with pan/zoom, templates (flowchart, sequence, class, ER, state, gantt,
pie, mindmap, gitGraph, journey), SVG/PNG export, and a diagram library.
Diagrams persist in localStorage and per-account in PostgreSQL (`diagrams`
table, `diagrams` tRPC router); local-only diagrams are imported to the
account on sign-in. `mermaid` and Monaco are dynamically imported after the
panel shell paints (skeleton / instantly-editable textarea meanwhile), so
opening is instant.

## Chat (Agent rename pending), LiteLLM gateway, ACP agents, assistant bridge

The Chat panel — to be renamed Agent, pending implementation — talks to
three backends, all behind the session-gated API:

- **Models (LiteLLM gateway).** A local [LiteLLM](https://docs.litellm.ai)
  proxy (`ops/litellm/config.yaml`, Python venv in `.venv-litellm/`,
  `dockflow-litellm` systemd unit) serves every provider as one
  OpenAI-compatible API on `http://127.0.0.1:4000/v1`. The browser never
  sees provider keys or the gateway master key: `POST /api/chat` (AI SDK UI
  message stream) and the `chat` tRPC router proxy server-side.
  `chat.models` reports `{gateway: 'up'|'down', models}`. The gateway
  starts with **zero provider keys** — add any of `OPENAI_API_KEY`,
  `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` (or point
  `OLLAMA_API_BASE` at a local Ollama) in `.env`, then
  `systemctl restart dockflow-litellm`. `LITELLM_MASTER_KEY` is required
  (generate with `openssl rand -hex 32`, prefix `sk-`);
  `LITELLM_DEFAULT_MODEL` optionally names the fallback model. Edit
  `ops/litellm/config.yaml` to add/rename models. Conversations and
  messages persist per user (`conversations` / `chat_messages` tables,
  `chat.conversations` / `chat.messages` routers; `kind` is
  `chat` | `acp` | `percy`).
- **Coding agents (ACP).** The `acp` tRPC router spawns
  [Agent Client Protocol](https://agentclientprotocol.com) agents as stdio
  subprocesses on explicit user action only: Claude Code
  (`claude-code-acp`, from `@zed-industries/claude-code-acp`), Codex
  (`codex-acp`, from `@zed-industries/codex-acp`), Gemini CLI
  (`gemini --experimental-acp`), and a bundled mock agent
  (`scripts/acp-mock-agent.ts`, no keys needed — good for testing).
  Commands resolve on PATH; override with `ACP_CLAUDE_CODE_COMMAND` /
  `ACP_CODEX_COMMAND` / `ACP_GEMINI_COMMAND`. Agents get an allowlisted env
  (`PATH`, `HOME`, plus `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` /
  `GEMINI_API_KEY` when set) and client capabilities for fs read/write and
  terminals, both restricted to the project root with `.env*` refused
  (same rules as the file explorer). Permission requests queue to the UI;
  updates stream over SSE at `GET /api/acp/events?sessionId=`.
- **Percy bridge.** Chat with Percy (the Muse agent on this machine)
  through a file mailbox at `~/workspace/percy-bridge/{inbox,outbox,processed}`
  (`PERCY_BRIDGE_DIR` overrides). Owner-only: `PERCY_BRIDGE_EMAIL` in
  `.env`, else the first registered user. Protocol for both sides:
  `ops/percy-bridge.md`.

Setup: `bun run db:push` (creates the chat tables), make sure
`LITELLM_MASTER_KEY` is in `.env`, and run `ops/ensure-stack.sh` (installs
and starts `dockflow-litellm` alongside the other units; the venv is
created with `python3 -m venv .venv-litellm && .venv-litellm/bin/pip install 'litellm[proxy]'`).

## Contributing

Contributions go through pull requests into `dev` (the protected
integration branch; `main` is promoted from `dev`). Branch off
`origin/dev`, keep the change scoped to one concern, and open the PR
against `dev` — the pull request template
(`.github/pull_request_template.md`) asks for the summary, scope, risk
tier, and exact verification run. Use the issue templates
(`.github/ISSUE_TEMPLATE/`) for bug reports, feature requests, and
questions; do not include secrets, tokens, or `.env` values in issues
or pull requests.

Before opening a PR:

```sh
bun install
bun run typecheck
bun test tests/unit/<touched-area>.test.ts   # targeted tests
bun run lint                                 # Biome
```

`bun run verify` is the full gate (docs, format, lint, typecheck,
build, smokes, budgets). For UI changes, attach a screenshot or say
plainly that the change is not verified in the live app — headless
checks alone are not UI acceptance. Update the owning row in the canonical `.agents/PLAN.md`
(TODO/BACKLOG/DECISIONS sections, root `PLAN.md` symlink) in the same change when
a slice lands or its status changes. Binding repo rules live in
`.agents/AGENTS.md` (also symlinked as `CONTRIBUTING.md`); never commit
secrets or `.env` values.

Security reports: see `SECURITY.md` (private reporting, not public
issues).

## Licence

Dockflow is free software licensed under the GNU Affero General
Public License v3.0 only (AGPL-3.0-only). See [`LICENSE`](LICENSE)
for the full text. In short: you may use, study, modify and share
Dockflow, but distributed modifications — and modified versions
offered to users over a network — must make their complete source
available under the same licence.
