# Host scaffold

Runs Dockflow on a personal machine from a git checkout. This is
the current serving path: the configured serving host serves the
live client this way, auto-updating to `origin/dev`, exposed
tailnet-only via Tailscale Serve (the Serve mapping is host
configuration, outside this scaffold). The in-app update feature
(`.agents/requirements/update-and-version-switching.md`) is the
planned successor.

Windows (PowerShell):
`.dev\ops\host\dockflow-host.ps1 install|autostart|no-autostart|start|stop|restart|status|update|watchdog|supervise|seed-e2e`
- `autostart` registers Scheduled Tasks `Dockflow` at logon
  (supervise + health restart) and `DockflowWatchdog` every 5 min,
  and removes the legacy `Dockflow-Update` task. `no-autostart`
  removes all three.
- `watchdog` is one 5-minute tick: clear a stale `.git/index.lock`
  (older than 10 min), probe health and restart the stack when
  unhealthy, then apply the ff-only `dev` update — restart only what
  changed (client-only via HMR, API only server/db/deps batched
  1/10min, db:push only schema, `.dev/scripts/classify-update.ts`).
  `update` runs the same ff-only update on its own.
- Embedded Postgres runs on `PGPORT=55432` (5432 often sits in
  Windows excluded port ranges).

macOS/Linux:
`.dev/ops/host/dockflow-host.sh install|autostart|no-autostart|start|stop|restart|status|update|supervise [branch]`
`.dev/ops/host/dockflow-host.sh seed-e2e --apply [--confirm-live-host]`
- `install` sets up deps/.env/schema and does not start anything.
- `autostart` registers LaunchAgent / systemd user unit (explicit only).
- `update` applies the same ff-only, restart-only-what-changed
  classification as Windows.

Decoder tools: the host scaffold provisions the image/CAD decoder
binaries (libheif `heif-convert`, ffmpeg with libjxl/exr, LibRaw
`dcraw_emu`, LibreDWG `dwg2dxf`) into `tools/<dir>/` via
`.dev/scripts/provision-tools.ts` — pinned, SHA-256-verified
downloads on Windows (ffmpeg via winget), distro-package check on
macOS/Linux, fail-soft at start; `bun .dev/scripts/provision-tools.ts
--check` reports each tool's source and version, `--install` repairs
a missing one. The server resolves env override, then `tools/`, then
PATH, and a missing decoder fails plainly in-product.

E2E seed (operator-only): seeding the known-password, host-access
e2e account is an explicit operator action — supervise, watchdog,
update and autostart never seed. The guard
(`.dev/scripts/serving-host.ts`) requires `--apply`, a
non-localhost (live) target also requires `--confirm-live-host`,
and unknown flags refuse. Flow: seed, verify, then delete the test
accounts.

```powershell
.dev\ops\host\dockflow-host.ps1 seed-e2e -Apply -ConfirmLiveHost
# verify against the host, then:
bun .dev/scripts/delete-test-accounts.ts --apply
```

```sh
.dev/ops/host/dockflow-host.sh seed-e2e --apply --confirm-live-host
bun .dev/scripts/delete-test-accounts.ts --apply
```

CI passes `--apply` against its own throwaway database.

Health: `GET /api/health` answers `{ ok, database }` — 200/`ok:true`
only when `database:'connected'`, otherwise 503/`ok:false`. The
supervisor probe (`.dev/scripts/health-check.ts`) requires 2xx +
`ok:true` + `database:'connected'`, so it also restarts a rolled-back
server that answers 200/`ok:true` with an unreachable database.

Ports: client 5173, API 3001, embedded Postgres 5432
(Windows: 55432, above). `.env` is generated locally with a
random secret and holds server secrets only; never commit it.
Logs and pid files: `data/host-logs/`. The assistant mailbox
defaults inside the checkout at `data/assistant-bridge/`
(`.dev/ops/assistant-bridge.md`). Backups are scheduled separately
(`.dev/ops/backup.md`) — the host scaffold does not run them.

RLS enforcement on a host checkout: `bun run db:roles -- --apply
--write-env` provisions the non-owner app role and sets
`DATABASE_RLS_ENFORCEMENT=enforce` in `.env` (see `.dev/ops/README.md`
§ RLS enforcement); the update loop's schema push then runs as the
migrator via `MIGRATION_DATABASE_URL`. Until then the default `warn`
mode logs why workspace RLS is bypassable and serves as before.

Signed host update manifests: each release publishes
`host-manifest.json` + `host-manifest.json.sig` (server + web
assets with SHA-256/size), signed with the same key as the client
updater bundles and mirrored to the rolling `updater` release.
Verify before trusting one, from a checkout:

`bun .dev/scripts/verify-host-update-manifest.ts --manifest host-manifest.json --signature host-manifest.json.sig --channel stable`

The public key defaults to the shipped updater pubkey in
`apps/native/tauri.conf.json`; `--pubkey` /
`DOCKFLOW_UPDATE_PUBKEY` override it for self-hosters with their
own signing key. Plan: `.agents/requirements/update-and-version-switching.md`.
