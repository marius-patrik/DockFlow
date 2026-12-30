# Dockflow ops — running the stack on any host

Current deployment shape: the live client is served from a
configured host running the host scaffold in `.dev/ops/host/`
(auto-updating to `origin/dev` about every 5 minutes, exposed
tailnet-only via Tailscale Serve); agents and development run on
a separate VM, where the systemd serving stack below is stopped
and only the branch sync/hygiene/capacity timers run
(`.dev/ops/ensure-stack.sh --hygiene-only`). The systemd stack is the
Linux serving/recovery path for any host that runs Dockflow
itself.

Reaching the serving host from the agent VM: the VM reaches the
tailnet through a proxy on port 3130 of the egress-proxy host.
`.dev/scripts/serving-host.ts` derives that proxy —
`DOCKFLOW_TAILNET_PROXY` when set, otherwise the `HTTPS_PROXY` host
reused on port 3130 — and probes through it with curl:

```sh
bun .dev/scripts/serving-host.ts proxy
bun .dev/scripts/serving-host.ts probe https://<host>.<tailnet>.ts.net:8443/api/health
# equivalent to: curl -x http://<proxy-host>:3130 <url>
```

Classification: `.dev/ops/` is deployment, not dev tooling and not
shipped code. The host scaffold (`.dev/ops/host/`), `ensure-stack.sh`,
the api/db/dev/litellm/tunnel units, backup units and
`.dev/ops/litellm/config.yaml` run a self-hosted Dockflow from a
checkout; the branch-hygiene, branch-sync and capacity timers are
development/agent infrastructure on the checkout host. Runtime
code the server itself spawns lives under `packages/server/src/` and ships
in the server archive; `.dev/ops/` does not ship in that archive.

The systemd units in `.dev/ops/systemd/` are **templates**: every
host/user/path/port is a placeholder rendered by
`.dev/ops/ensure-stack.sh` from environment variables defined in
`.dev/ops/defaults.sh`. Defaults derive from the deployment itself (home from
`$HOME`, bun/gh from PATH, direct outbound, origin derived from
HOST/PORT) — no operator or machine is baked in. On a new host, set
the variables below and run the installer — no file edits needed.
`.dev/ops/ensure-stack.sh --check` names anything missing or invalid
(home, bun, env file, public origin, PITR retention) before
installing. `DOCKFLOW_PUBLIC_URL` must be an origin only — scheme
plus host[:port], no path/query/fragment/credentials — and
`DOCKFLOW_PITR_RETENTION_DAYS` a positive integer. Rendering fails
closed on any unrendered `@VAR@` placeholder, and installing
verifies the backup/PITR timers actually enabled instead of
reporting a healthy stack with backups silently off.

```sh
# Preview what would be installed (no systemctl, no downloads):
.dev/ops/ensure-stack.sh --render-only /tmp/dockflow-units

# Install + start (idempotent; also the watchdog/recovery entry point):
.dev/ops/ensure-stack.sh

# Timers only (branch sync/hygiene/capacity), serving stack untouched —
# for a checkout host where Dockflow is served from elsewhere:
.dev/ops/ensure-stack.sh --hygiene-only
```

Do not copy `.dev/ops/systemd/*.service` into `/etc/systemd/system/`
unrendered — systemd would see literal placeholders.

## Variables (defaults in `.dev/ops/defaults.sh`)

| Variable | Default | Used for |
|---|---|---|
| `DOCKFLOW_PROJECT_DIR` | checkout containing `.dev/ops/` | `WorkingDirectory`, tunnel path, `.env`/venv location |
| `DOCKFLOW_HOME` | `$HOME` | `HOME` pinned in units (systemd runs as root, `HOME=/root` breaks home-relative tool lookup); base for tools/ssh defaults |
| `DOCKFLOW_TOOLS_DIR` | `$DOCKFLOW_HOME/workspace/tools` | downloaded typst/pandoc/ngspice |
| `DOCKFLOW_BUN_BIN` | `command -v bun` | `ExecStart` for api/db/dev units |
| `DOCKFLOW_PATH` | bun dir + `/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin` | unit `PATH` (`/usr/sbin` for `useradd`) |
| `DOCKFLOW_SYSTEMD_DIR` | `/etc/systemd/system` | where rendered units install |
| `DOCKFLOW_SYSTEMCTL_BIN` | `systemctl` | systemctl command |
| `DOCKFLOW_BRANCH_HYGIENE_RUNNER` | `$DOCKFLOW_HOME/workspace/projects/dockflow-wt/branch-hygiene-runner` | worktree pinned to `origin/dev` the branch-hygiene timer runs from (bootstrapped by ensure-stack) |
| `DOCKFLOW_BACKUP_DIR` | `$DOCKFLOW_HOME/workspace/backups/dockflow` | daily `dockflow-backup.timer` destination (ensure-stack creates it, renders it into the unit) |
| `DOCKFLOW_ENV_FILE` | `$DOCKFLOW_PROJECT_DIR/.env` | LiteLLM unit `EnvironmentFile` |
| `DOCKFLOW_EGRESS_PROXY` | empty = direct outbound (never inherited from `HTTPS_PROXY` — rendered units persist on disk; hosts behind a proxy set it explicitly) | outbound proxy in api/litellm/tunnel; **empty = direct outbound** |
| `DOCKFLOW_NO_PROXY` | `127.0.0.1,localhost,::1` | api unit `NO_PROXY` |
| `DOCKFLOW_LITELLM_NO_PROXY` | `127.0.0.1,localhost` | LiteLLM unit `NO_PROXY` (httpx breaks on bracketed IPv6) |
| `PANDOC_BIN` / `TYPST_BIN` | `$DOCKFLOW_TOOLS_DIR/pandoc-3.8.2.1/bin/pandoc`, `…/typst-x86_64-unknown-linux-musl/typst` | document tools in api unit |
| `DOCKFLOW_PANDOC_VERSION` / `DOCKFLOW_PANDOC_ARCH` | `3.8.2.1` / `linux-amd64` | pandoc download in ensure-stack |
| `DOCKFLOW_TYPST_VERSION` / `DOCKFLOW_TYPST_TARGET` | `0.15.1` / `x86_64-unknown-linux-musl` | typst download in ensure-stack |
| `DOCKFLOW_NGSPICE_BIN` | `$DOCKFLOW_TOOLS_DIR/ngspice/usr/bin/ngspice` | PCB simulation (`DOCKFLOW_NGSPICE` in api unit) |
| `GH_BIN` | `command -v gh` | GitHub CLI for device-flow login |
| `YT_DLP_BIN` / `DOCKFLOW_YT_DLP_ASSET` | `$DOCKFLOW_TOOLS_DIR/music/yt-dlp`, `yt-dlp_linux` | yt-dlp standalone binary ensure-stack downloads when missing (music/video acquisition) |
| `ARIA2_BIN` | `$DOCKFLOW_TOOLS_DIR/aria2/aria2c` | aria2 wrapper ensure-stack extracts from Ubuntu .debs when no PATH `aria2c` (magnet acquisition) |
| `DOCKFLOW_CAD_VENV_DIR` / `DOCKFLOW_CAD_OCP_PACKAGE` / `DOCKFLOW_PYTHON_BIN` | `$DOCKFLOW_TOOLS_DIR/cad-venv`, `cadquery-ocp==8.0.1.2.0`, `python3` | CAD kernel venv ensure-stack rebuilds when OCP import is broken; `DOCKFLOW_SKIP_CAD_VENV=1` opts out |
| `DOCKFLOW_TUNNEL_HOST` | `dockflow-host` | reverse-tunnel ssh destination (alias or `user@host`) |
| `DOCKFLOW_SSH_BIN` / `DOCKFLOW_SSH_CONFIG` | `ssh` / `$DOCKFLOW_HOME/.ssh/config` | tunnel ssh command/config |
| `DOCKFLOW_TUNNEL_REMOTE_BIND` / `_REMOTE_PORT` | `127.0.0.1` / `5173` | listen side on the tunnel host |
| `DOCKFLOW_TUNNEL_LOCAL_BIND` / `_LOCAL_PORT` | `127.0.0.1` / derived | local side the tunnel forwards to: dev client `5173` in dev mode, API port in production; an explicit `_LOCAL_PORT` always wins |
| `DOCKFLOW_API_PORT` | `3001` | API port the production tunnel target derives from; mirror a custom `PORT`/`API_PORT` in `.env` |
| `DOCKFLOW_TUNNEL_RETRY_SEC` | `10` | tunnel reconnect delay |
| `DOCKFLOW_TUNNEL_ALIVE_INTERVAL` / `_ALIVE_COUNT` / `_CONNECT_TIMEOUT` | `15` / `2` / `10` | ssh keepalive/connect timeouts |
| `DOCKFLOW_LITELLM_BIN` | `$DOCKFLOW_PROJECT_DIR/.venv-litellm/bin/litellm` | LiteLLM gateway binary |
| `DOCKFLOW_LITELLM_HOST` / `DOCKFLOW_LITELLM_PORT` | `127.0.0.1` / `4000` | LiteLLM bind; keep `LITELLM_BASE_URL` in `.env` in sync |
| `DOCKFLOW_PUBLIC_URL` | empty = derive from HOST/PORT | public origin rendered into the api unit as `PUBLIC_URL` |
| `DOCKFLOW_PITR_DIR` / `DOCKFLOW_PITR_RETENTION_DAYS` | `$DOCKFLOW_HOME/workspace/backups/dockflow-pitr` / `14` | PITR base backups + WAL archive (`.dev/ops/backup.md` § PITR), daily `dockflow-pitr.timer` |
| `DOCKFLOW_SERVING_MODE` | `dev` | `dev` = Rsbuild HMR dev server on 5173 (auto-updating live host); `production` = ensure-stack builds the client and the API serves `dist/` same-origin under `NODE_ENV=production`, no dev client unit; any other value is refused. Production requires `DOCKFLOW_PUBLIC_URL` (`--check` enforces it) |

Production serving: `DOCKFLOW_SERVING_MODE=production DOCKFLOW_PUBLIC_URL=https://<origin> .dev/ops/ensure-stack.sh`
builds the client before touching any unit (a failed build leaves the
running stack untouched), renders `NODE_ENV=production` into the API
unit, stops any leftover dev client unit, and restarts the API so the
rebuilt `dist/` and current server code are what serve. The public
origin (reverse proxy, Tailscale Serve, tunnel) must reach the API
port — the API serves the client same-origin in production, there is
no separate client server on 5173; the tunnel local port derives to
the API port (`DOCKFLOW_API_PORT`, default 3001) unless
`DOCKFLOW_TUNNEL_LOCAL_PORT` is set explicitly. Re-running ensure-stack
is the production update path.

Example — another user/host, direct outbound, no tunnel host alias:

```sh
DOCKFLOW_HOME=/home/alice \
DOCKFLOW_BUN_BIN=/home/alice/.bun/bin/bun \
DOCKFLOW_PATH=/home/alice/.bun/bin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
DOCKFLOW_EGRESS_PROXY= \
DOCKFLOW_TUNNEL_HOST=alice@laptop.example \
  .dev/ops/ensure-stack.sh
```

Rendered tunnel values are pinned as `Environment=` in
`dockflow-tunnel.service` (systemd inherits no environment), so
re-run `.dev/ops/ensure-stack.sh` after changing any variable; it
re-renders, and restarts the stack only if a unit actually changed.

## Auth origin (`PUBLIC_URL`)

`PUBLIC_URL` in `.env` (see `.env.example`; legacy `BETTER_AUTH_URL`
also works) is the origin users' browsers use to reach Dockflow.
Unset, it derives from `HOST`/`PORT` in production and stays the
Rsbuild dev origin (`http://127.0.0.1:5173`) in dev. Set it to your
real origin whenever Dockflow is reached any other way — another
port, a LAN hostname, a Tailscale Serve name
(`https://<host>.<tailnet>.ts.net:8443`), or a reverse proxy — and
register OAuth callbacks as
`<PUBLIC_URL>/api/auth/callback/<provider>`. Additional origins
users may arrive from go in `TRUSTED_ORIGINS` (legacy
`BETTER_AUTH_TRUSTED_ORIGINS`; comma-separated). Ports: dev client
`5173`, API `PORT` (legacy `API_PORT`, default `3001`), LiteLLM
`4000` — if you move the client port, move `PUBLIC_URL` and the
tunnel ports with it.

## Postgres observability preload

The compose deployment and the embedded cluster (`bun run
db:embedded`) both start Postgres with `pg_stat_statements` +
sampled `auto_explain` preloaded and `log_min_duration_statement`
on the `DATABASE_SLOW_QUERY_LOG_MS` threshold (default 1000ms) —
one shared flag set in
`packages/server/src/db/observability-postgres-flags.ts`. On an
external/managed Postgres, set
`shared_preload_libraries=pg_stat_statements,auto_explain` (plus
the same `auto_explain.*` sampling settings) in the server config
and restart it; until then `db.observability` alerts that
`pg_stat_statements` is not enabled and statement ranking stays
empty. Everything else serves normally without it.

## RLS enforcement (app non-owner role)

Workspace row-level security only binds a non-owner, `NOBYPASSRLS`
app role; a single-role install connecting as the table owner (or a
superuser) bypasses it. The switch is `DATABASE_RLS_ENFORCEMENT`:

- `warn` (default): the server starts and logs every reason RLS is
  bypassable. Existing single-role installs keep running.
- `enforce`: the server refuses to start unless `DATABASE_URL` is
  provably the configured app role (`DATABASE_APP_ROLE`, default
  `dockflow_app`): non-owner, `NOSUPERUSER NOBYPASSRLS NOCREATEROLE
  NOCREATEDB NOREPLICATION`, DML on every public table, a distinct
  `BYPASSRLS` migrator (`DATABASE_MIGRATOR_ROLE`) owning the schema,
  a contained panel role (`DATABASE_PANEL_ROLE`) the app can
  `SET LOCAL ROLE` to, and `ENABLE` + `FORCE` row security with
  policies on `workspaces`/`workspace_members`/`workspace_invites`.
  An invalid value also refuses startup (a typo never downgrades).
- `off`: explicit single-user opt-out, no startup probe.

Provisioning is a host action (role creation, passwords and
ownership transfer never live in migrations; migration `0013` and
`db:push` apply the conditional grants/FORCE DDL and skip with a
notice when the connecting role lacks the privilege):

```sh
bun run db:roles -- --check          # blockers, exit 1 while bypassable
bun run db:roles -- --apply --write-env
```

`--apply` connects as `ADMIN_DATABASE_URL` (else
`MIGRATION_DATABASE_URL`, else `DATABASE_URL`) — a superuser, or a
`CREATEROLE` admin where the roles already carry the right
`BYPASSRLS` attributes. It creates/refreshes migrator (LOGIN,
`BYPASSRLS`), app (LOGIN, `NOBYPASSRLS`, DML only) and panel
(NOLOGIN, internal tables revoked) roles, transfers ownership to
the migrator, FORCEs workspace RLS, verifies as the app role with a
rolled-back cross-tenant probe, and only then rewrites `.env`
(`DATABASE_URL` app, `MIGRATION_DATABASE_URL` migrator,
`DATABASE_RLS_ENFORCEMENT=enforce`; backup `.env.pre-rls.bak`).
Passwords are generated and written only to `.env` (mode 0600),
never printed; supply `DATABASE_APP_PASSWORD` /
`DATABASE_MIGRATOR_PASSWORD` in the shell to choose them. Restart
the API afterwards. On a hosted Postgres where you cannot create
roles or transfer ownership, `--apply` stops naming that blocker —
ask the provider/admin to create the three roles, then re-run.

Rollback: `bun run db:roles -- --rollback --write-env` restores the
pre-switch `DATABASE_URL` and sets `warn` (the previous role keeps
the DML grant `--apply` left for it); restart the API. Roles and
grants stay in place, so re-applying is idempotent.

`DATABASE_DIRECT_URL`/`DATABASE_REPLICA_URL`, when set, must also
connect as the app role (or an equally contained read role), never
the migrator/owner — the startup gate proves the primary pool, and
a bypassing side connection would reopen the hole. `db:roles
--check` names a direct/replica URL connecting as the migrator or
panel role as a blocker (exit 1 even when the primary pool is
enforced), and `--apply` refuses before any database change while
one is set. The `.env` rewrite also collapses duplicate key lines,
so a stale second `DATABASE_URL`/`DATABASE_RLS_ENFORCEMENT` line
cannot override the flip depending on loader duplicate handling.

Adopting reviewed migrations on a push-converged host database:
`bun run db:migrate -- --record-applied-through <latest-tag>` verifies
the schema already contains every table those migrations create and
records them in the drizzle journal without executing DDL; after that
`bun run db:migrate` applies only newer migrations and is the
production schema path (`db:push` refuses production).

In `enforce` mode schema changes run as the migrator only:
`db:migrate`/`db:push` already prefer `MIGRATION_DATABASE_URL`, and
the host scaffold update uses it for its schema push. Built-in
Database-panel schema DDL (create/drop/alter table) needs ownership
and therefore fails under the app role; use a migration or an
external connection for DDL. Raw panel SQL keeps working through
the panel role.
