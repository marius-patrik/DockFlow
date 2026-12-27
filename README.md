# Dockflow

A starter workbench app scaffolded by Percy (Muse) for Patrik.

## Stack

- **Client:** Rsbuild + React 19 + TypeScript, packaged with Tauri 2
- **Package manager / API runtime:** Bun
- **API:** tRPC (`@trpc/server` fetch adapter on Bun) + TanStack Query client
- **Auth:** Better Auth (email + password plus GitHub/Google/Apple social
  sign-in when their OAuth credentials are set in `.env`, Drizzle adapter on
  PostgreSQL, sessions gate the notes API and the terminal). Social scopes
  cover using the services (GitHub repos, Google Drive/Calendar/Gmail
  read-only) via stored, auto-refreshed OAuth tokens; the Data panel shows
  linked accounts and live service data. OAuth callback URLs are
  `http://127.0.0.1:5173/api/auth/callback/<provider>` (Apple additionally
  requires a verified HTTPS domain, so it cannot complete on localhost).
- **Layout:** Dockview (`dockview-react`)
- **Graph:** React Flow (`@xyflow/react`) with Dagre auto-layout
- **Editor / terminal:** Monaco (`@monaco-editor/react`), xterm.js with a
  Bun PTY shell over WebSocket
- **Animation:** Motion (`motion/react`)
- **i18n:** i18next + react-i18next (EN / CS / SK)
- **State:** Zustand
- **Database:** PostgreSQL + Drizzle ORM / drizzle-kit
- **Icons:** Lucide, Lucide Animated, Simple Icons
- **Lists:** TanStack Virtual (`@tanstack/react-virtual`)
- **Styling / UI:** Tailwind CSS 4, shadcn/ui (Base UI, Nova style — 63 of the 65 registry components added via
  the shadcn CLI into `src/components/ui` and showcased in the Components
  panel; `sonner` is superseded by `toast` and `form` by `field` under Base UI)
- **Lint / format:** Biome (generated shadcn components are lint-exempt via
  an override in `biome.json`)

The UI is a full shadcn shell — collapsible sidebar, header with an
omnibar/command palette (Cmd/Ctrl+K, includes ripgrep file search), and a
footer status bar — around a Dockview workspace with split / float / popout /
maximize window management. Layouts persist in Zustand + localStorage and
sync to PostgreSQL tied to the signed-in account. Panels: overview, the shadcn component gallery, React Flow + Dagre diagram, file explorer (custom tree,
Simple Icons brand icons, real file CRUD), Monaco editor editing real files
(Cmd/Ctrl+S saves), git client (simple-git + dugite's bundled git: status,
stage/unstage, commit, branches, fetch/pull/push, log, Monaco DiffEditor and
react-diff-view word-level diffs), GitHub client (Octokit: viewer, repos,
issues, pull requests — needs the GitHub OAuth app from TODO.md), virtualised
list, tRPC/Postgres notes + connected services, and a live xterm.js terminal.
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

The Tauri shell lives in `src-tauri/` and points at the Rsbuild dev server
(`http://127.0.0.1:5173`) in development and `../dist` in production.

## Quality checks

```sh
bun run typecheck
bun run lint         # Biome check
bun run format       # Biome check --write
bun run build        # production client build into dist/
```
