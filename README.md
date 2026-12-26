# Dockflow

A starter workbench app scaffolded by Percy (Muse) for Patrik.

## Stack

- **Client:** Rsbuild + React 19 + TypeScript, packaged with Tauri 2
- **Package manager / API runtime:** Bun
- **Layout:** Dockview (`dockview-react`)
- **Graph:** React Flow (`@xyflow/react`)
- **i18n:** i18next + react-i18next (EN / CS / SK)
- **State:** Zustand
- **Database:** PostgreSQL + Drizzle ORM / drizzle-kit
- **Icons:** Lucide, Lucide Animated, Simple Icons
- **Lists:** TanStack Virtual (`@tanstack/react-virtual`)
- **Styling / UI:** Tailwind CSS 4, shadcn/ui-style components (`components.json`,
  `src/components/ui`) built on Base UI (`@base-ui/react`)
- **Lint / format:** Biome

The demo UI is a Dockview layout with four panels: an overview (stack,
Zustand counter, Base UI dialog, brand + animated icons), a React Flow
diagram of the architecture, a 10,000-row virtualised list, and a data
panel talking to the Bun API.

## Run the client (hot reload)

```sh
bun install
bun run dev        # Rsbuild dev server on http://127.0.0.1:5173 with HMR
```

## Run the API + database

```sh
cp .env.example .env
docker compose up -d     # PostgreSQL on 127.0.0.1:5432
bun run db:push          # create tables from src/db/schema.ts via Drizzle
bun run server           # Bun API on http://127.0.0.1:3001
```

The Rsbuild dev server proxies `/api/*` to the Bun API. Without
`DATABASE_URL`, the API still runs and reports `database: "not-configured"`.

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
