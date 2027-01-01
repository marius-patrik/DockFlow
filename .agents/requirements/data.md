# Database requirements (`data`) <!-- req:data-0001 -->

Status: partial (PRD §5.6); the checklist below is the parity <!-- req:data-0002 -->
record and counts derive from `bun .dev/scripts/parity-count.ts`.
Open gaps: live verification against a real
MySQL/MariaDB server, and the database-foundations wiring programme
that runs after TODO zero. Panel id `data` in the `PANEL_IDS`
registry (`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope <!-- req:data-0003 -->

Database is the database client: browse tables, edit rows, inspect <!-- req:data-0004 -->
structure, and run SQL against saved connections. Engines are
Postgres, MySQL/MariaDB, and SQLite; the built-in Dockflow Postgres
is the default connection.

## User-visible behaviour <!-- req:data-0005 -->

- Table grid with server pagination, sort, and filter; inline <!-- req:data-0006 -->
  edit/insert/delete with primary-key validation; structure and DDL
  views.
- A Monaco SQL console, read-only by default, with the omnibar <!-- req:data-0007 -->
  driving table selection and focused cell actions in the global
  toolbar.
- A collapsible, resizable, persisted tables sidebar, consistent <!-- req:data-0008 -->
  with the main sidebar.

## API, data, and persistence <!-- req:data-0009 -->

- Server procedures: the `db` tRPC router (connections, inspection, <!-- req:data-0010 -->
  rows, schema, query, role health); drivers and query execution run
  on the server. Every procedure projects as an MCP tool.
- Saved connections persist per account in `db_connections`, with <!-- req:data-0011 -->
  passwords AES-256-GCM encrypted server-side. Panel state and
  settings persist in localStorage and Postgres per account.

## Configuration <!-- req:data-0012 -->

Preferences → Database: `database.showInternalTables` (machine-owner <!-- req:data-0013 -->
account), plus per-connection engine, host, port, database, username,
SSL, and SQLite file path edited in the panel.

## Invariants and security <!-- req:data-0014 -->

- Read-only SQL is single-statement and engine-enforced on every <!-- req:data-0015 -->
  engine; raw SQL runs under a restricted role.
- App-internal tables stay hidden and unreachable until the <!-- req:data-0016 -->
  machine-owner account reveals them in Preferences.
- Connection passwords stay server-side, encrypted at rest, and <!-- req:data-0017 -->
  outside client payloads; SQLite files are confined to the project
  `data/` directory.

## Verification <!-- req:data-0018 -->

`.dev/scripts/security-smoke.ts`, `.dev/scripts/client-smoke.ts`, and <!-- req:data-0019 -->
`bun run verify`; parity boxes flip only with end-to-end
verification against the named engine.

## Links <!-- req:data-0020 -->

- [PRD §5.6](../PRD.md) · [Database requirements](database.md) <!-- req:data-0021 -->
- Contracts: [database design](database-design.md), <!-- req:data-0022 -->
  [database contracts](database-contracts.md)
- Decisions: [0002 plain Postgres](../decisions/0002-plain-postgres-not-supabase.md), <!-- req:data-0023 -->
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [0022 parity checklists](../decisions/0022-parity-checklists.md)
