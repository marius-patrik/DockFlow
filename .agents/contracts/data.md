# Database contract (`data`)

Status: partial (PRD §5.6), parity 33/191 in the requirements
checklist; open gaps: live verification against a real
MySQL/MariaDB server, and the database-foundations wiring programme
that runs after TODO zero. Panel id `data` in the `PANEL_IDS`
registry (`src/lib/layout/panel-ids.ts`).

## Purpose and scope

Database is the database client: browse tables, edit rows, inspect
structure, and run SQL against saved connections. Engines are
Postgres, MySQL/MariaDB, and SQLite; the built-in Dockflow Postgres
is the default connection.

## User-visible behaviour

- Table grid with server pagination, sort, and filter; inline
  edit/insert/delete with primary-key validation; structure and DDL
  views.
- A Monaco SQL console, read-only by default, with the omnibar
  driving table selection and focused cell actions in the global
  toolbar.
- A collapsible, resizable, persisted tables sidebar, consistent
  with the main sidebar.

## API, data, and persistence

- Server procedures: the `db` tRPC router (connections, inspection,
  rows, schema, query, role health); drivers and query execution run
  on the server. Every procedure projects as an MCP tool.
- Saved connections persist per account in `db_connections`, with
  passwords AES-256-GCM encrypted server-side. Panel state and
  settings persist in localStorage and Postgres per account.

## Configuration

Preferences → Database: `database.showInternalTables` (machine-owner
account), plus per-connection engine, host, port, database, username,
SSL, and SQLite file path edited in the panel.

## Invariants and security

- Read-only SQL is single-statement and engine-enforced on every
  engine; raw SQL runs under a restricted role.
- App-internal tables stay hidden and unreachable until the
  machine-owner account reveals them in Preferences.
- Connection passwords stay server-side, encrypted at rest, and
  outside client payloads; SQLite files are confined to the project
  `data/` directory.

## Verification

`.dev/scripts/security-smoke.ts`, `.dev/scripts/client-smoke.ts`, and
`bun run verify`; parity boxes flip only with end-to-end
verification against the named engine.

## Links

- [PRD §5.6](../PRD.md) · [Database requirements](../requirements/database.md)
- Plans: [database design](../notes/plans/database-design.md),
  [database contracts](../notes/plans/database-contracts.md)
- Decisions: [0002 plain Postgres](../decisions/0002-plain-postgres-not-supabase.md),
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [0022 parity checklists](../decisions/0022-parity-checklists.md)
