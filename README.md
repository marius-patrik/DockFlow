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
- **Styling / UI:** Tailwind CSS 4, shadcn/ui (Base UI, Nova style — every
  component added via the shadcn CLI into `src/components/ui`, showcased in
  the Components panel)
- **Lint / format:** Biome (generated shadcn components are lint-exempt via
  an override in `biome.json`)

The demo UI is a Dockview layout: overview, a gallery importing every
shadcn component, a React Flow architecture diagram with Dagre layout
buttons, a Monaco editor, a 10,000-row virtualised list, a tRPC/Postgres
notes panel, and a live xterm.js terminal into the host shell.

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
