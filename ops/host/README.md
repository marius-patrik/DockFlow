# Host scaffold (interim)

Runs Dockflow on a personal machine from a git checkout until the
in-app update feature lands (`docs/plans/update-and-version-switching.md`),
then this folder is deleted.

Windows (PowerShell):
`ops\host\dockflow-host.ps1 install|autostart|start|stop|status|update`
- `autostart` = Scheduled Task at logon (supervise + health restart)
  and `Dockflow-Update` every 5 min (ff-only `dev`, install, db:push, restart).

macOS/Linux:
`ops/host/dockflow-host.sh install|autostart|start|stop|status|update`
- `install` sets up deps/.env/schema and does not start anything.
- `autostart` registers LaunchAgent / systemd user unit (explicit only).

Ports: client 5173, API 3001, embedded Postgres 5432. `.env` is
generated locally with a random secret; never commit it. Logs and pid
files: `data/host-logs/`.
