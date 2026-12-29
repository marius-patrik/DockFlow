# Dockflow backup / restore

Logical backups of the PostgreSQL database: `pg_dump` custom format plus a
JSON manifest sidecar with the dump's SHA-256. Restore verifies the manifest,
size, checksum and archive table of contents before it touches the target,
and refuses unsafe targets by default. Issues: #341 (backup/restore +
production serving), #337 (production migrations / PITR; this is the
logical-backup half — see "Limits").

## Requirement: PostgreSQL client tools

`pg_dump` and `pg_restore` must be installed and match the server's major
version (`pg_dump` refuses to dump a newer server). Resolution order:
`DOCKFLOW_PG_DUMP` / `DOCKFLOW_PG_RESTORE`, then `DOCKFLOW_PG_BIN_DIR`, then
`PATH`. Missing tools are a hard refusal — no degraded backup is produced.

- Debian/Ubuntu: `apt install postgresql-client-17` (match your server).
- Docker Compose stack (`docker-compose.yml`, postgres:17): the client tools
  live in the container; either install the client on the host or run the
  backup from a host that has them. The embedded cluster
  (`bun run db:embedded`) ships server binaries only, no `pg_dump`.

## Back up

```sh
# Source from $DATABASE_URL, output dir explicit:
bun .dev/scripts/backup.ts --out /var/backups/dockflow

# Or fully explicit (password only ever travels via PGPASSWORD env):
bun .dev/scripts/backup.ts \
  --source-url postgres://dockflow:…@127.0.0.1:5432/dockflow \
  --out /var/backups/dockflow
```

Output: `dockflow-<db>-<UTC timestamp>.dump` +
`dockflow-<db>-<UTC timestamp>.dump.manifest.json`. The dump is written to a
temp file, verified (`pg_restore --list` TOC non-empty), then renamed into
place; a failed run leaves no partial backup, and an existing backup is
never overwritten. The manifest records created-at, byte count, SHA-256,
source host/port/user/database (never the password), `pg_dump` version and
TOC entry count.

Retention is the operator's job for now: prune old `.dump` +
`.dump.manifest.json` pairs together, and copy them off the host — a backup
on the same disk as the database only covers logical mistakes, not disk loss.

## Restore

Restore into a **separate** database first, verify, then cut over. The
target comes from `--target-url` or `$RESTORE_DATABASE_URL` — deliberately
never `$DATABASE_URL`, so the ambient app environment cannot become the
target by habit.

```sh
createdb -h 127.0.0.1 -U dockflow dockflow_restore   # or psql -c 'create database …'

# 1. Verify everything, touch nothing:
bun .dev/scripts/restore.ts \
  --manifest /var/backups/dockflow/dockflow-dockflow-20261228T121900Z.dump.manifest.json \
  --target-url postgres://dockflow:…@127.0.0.1:5432/dockflow_restore \
  --dry-run

# 2. Restore (drops/recreates the dumped objects in the target,
#    single transaction, stops on first error):
bun .dev/scripts/restore.ts --manifest … --target-url … --yes
```

Refusals (all fail-closed, nothing touched): missing `--yes`, missing or
invalid manifest, dump size/checksum/TOC mismatch, target is a system
database (`postgres`, `template0/1`), target is the database the backup was
taken from. `--allow-same-target` overrides only that last guard, for a
deliberate in-place restore.

A dump whose manifest is lost can still be restored manually —
`pg_restore --clean --if-exists --no-owner --no-acl -h … -d <db> <dump>` —
but then nothing verifies its integrity; prefer re-taking the backup.

After restoring, point the app at the restored database (`DATABASE_URL`)
and run migrations forward with `bun run db:migrate` if the backup predates
the current schema. Never `db:push` in production (#337).

## Drill (prove it before you need it)

```sh
bun .dev/scripts/backup-drill.ts
```

Spins a throwaway local cluster (needs `initdb`/`pg_ctl` too — the full
`postgresql` package, or `DOCKFLOW_PG_BIN_DIR`), seeds it, backs up, checks
the refusal cases (overwrite, same-target, missing manifest, tampered
dump), restores into a second database and asserts the content hash and
sequence state match the source exactly. No production data or credentials;
temp dir is deleted on success, kept with its path printed on failure. Run
it after upgrading PostgreSQL or changing anything in `.dev/scripts/backup*`.
It is deliberately not part of `.dev/scripts/verify.ts`'s smoke glob: hosts
without client tools must fail the drill loudly, not skip it silently.

## Scheduling (production serving)

Templates in `.dev/ops/backup/` (`dockflow-backup.service` + `.timer`, daily,
`Persistent=true`) follow the `.dev/ops/systemd/` placeholder convention
(`@DOCKFLOW_…@`, see `.dev/ops/README.md`). A full `.dev/ops/ensure-stack.sh` run
renders, installs and enables them (#341): it creates
`$DOCKFLOW_BACKUP_DIR` (default
`$DOCKFLOW_HOME/workspace/backups/dockflow`, `.dev/ops/defaults.sh`), renders
that path into the service, and `enable --now`s the timer. The
`--hygiene-only` mode installs only the branch/capacity timers and
leaves backup scheduling untouched. The service takes `DATABASE_URL`
from the project `.env`; `.dev/scripts/backup.ts` still refuses to run
without a source. Preview with `.dev/ops/ensure-stack.sh --render-only DIR`
(includes both backup units).

On a host served by the `.dev/ops/host/` scaffold (the current
serving-host deployment), schedule `bun .dev/scripts/backup.ts --out <dir>` with the
host's own scheduler (Task Scheduler / launchd / cron) against that
host's database — the scaffold does not run backups, and a backup
timer on another machine only covers the database it can reach.

## Limits (honest scope)

- Logical backup only: restore point = backup time. WAL archiving /
  point-in-time recovery is the #337 remainder, scheduled after the
  current fix freeze.
- One database per backup; roles/grants are not dumped (`--no-owner
  --no-acl`), so the target role must already exist.
- Backups are unencrypted files containing full database contents; store
  them with the same care as the database itself.
