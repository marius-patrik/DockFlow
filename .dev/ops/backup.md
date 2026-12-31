# Dockflow backup / restore

Two layers: logical backups (`pg_dump` custom format plus a JSON manifest
sidecar with the dump's SHA-256; restore verifies manifest, size, checksum
and archive table of contents before it touches the target) and physical
point-in-time recovery (base backups + continuous WAL archiving, § PITR).
Issues: #341 (backup/restore + production serving), #337 (PITR).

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

## PITR (WAL archiving + point-in-time recovery, #337)

Configuration is environment-only: `DOCKFLOW_PITR_DIR` (required,
absolute; base backups live here), `DOCKFLOW_PITR_WAL_DIR` (default
`$DOCKFLOW_PITR_DIR/wal`), `DOCKFLOW_PITR_RETENTION_DAYS` (default 14),
`DOCKFLOW_PITR_ARCHIVE_TIMEOUT_SEC` (60), `DOCKFLOW_PITR_MAX_WAL_SENDERS`
(4), `DOCKFLOW_PITR_WAL_KEEP_SIZE` (1GB).

```sh
export DOCKFLOW_PITR_DIR=/var/backups/dockflow-pitr
# 1. Server settings (apply to postgresql.conf, restart PostgreSQL):
bun .dev/scripts/pitr.ts config
# 2. Base backup (pg_basebackup; manifest sidecar with start WAL):
bun .dev/scripts/pitr.ts base-backup --source-url postgres://dockflow:…@127.0.0.1:5432/dockflow
# 3. Restore to a point in time (dry-run plan first, then --yes):
bun .dev/scripts/pitr.ts restore --base $DOCKFLOW_PITR_DIR/base-<timestamp> \
  --target-dir /var/lib/postgresql/dockflow-restore \
  --target time:2026-12-29T12:30:00Z --port 5544
bun .dev/scripts/pitr.ts restore … --yes
#    then start PostgreSQL on the target dir: it replays archived WAL
#    to the target and promotes. Targets: time:<ISO>, lsn:<X/Y>,
#    name:<restore point>, immediate.
# 4. Retention (newest base backup always kept):
bun .dev/scripts/pitr.ts prune          # plan
bun .dev/scripts/pitr.ts prune --yes
```

`archive_command` refuses to overwrite an archived segment (collision =
corruption or two clusters sharing one archive). Restore refuses
non-empty targets and targets inside the backup/archive trees. The
daily `dockflow-pitr.timer` (`.dev/ops/backup/`, rendered by
ensure-stack) takes a base backup and prunes; copy the PITR directory
off-host for disk-loss coverage, and run the drill after PostgreSQL
upgrades:

```sh
bun .dev/scripts/pitr-drill.ts   # throwaway cluster: base backup ->
                                 # WAL archive -> restore to target time
```

## Recovery promise, monitoring, drills, object storage (§18)

`bun .dev/scripts/pitr.ts policy` renders the RPO/RTO/retention
promise from the live configuration (RPO = `archive_timeout`, PITR
window = retention days, monthly fulls, RTO target, drill cadence).
Set `DOCKFLOW_PITR_OFFSITE_DIR` (absolute, different from the base/WAL
dirs — the off-site immutable copy destination) and
`DOCKFLOW_PITR_ENCRYPTION` (`age`/`s3-sse-kms`/`filesystem`); until
both are set the rendered promise names them as open gaps.

Archive monitoring: `db.observability` reads `pg_stat_archiver`
(failures, archived count, last-success age) and alerts on failures
and on a last success over an hour old — an `archive_command` that
stopped succeeding is silent data loss.

Restore drills run monthly via `dockflow-restore-drill.timer`
(rendered and enabled by ensure-stack; a timer that fails to enable
fails setup). Both drills use throwaway isolated clusters and record
the last successful drill in `$DOCKFLOW_PITR_DIR/restore-drill-status.json`;
`bun .dev/scripts/pitr.ts drill-status` exits non-zero when the
record is missing, failed, or stale past
`DOCKFLOW_RESTORE_DRILL_CADENCE_DAYS` (default 30). Before cutover a
restored database answers the read-only acceptance queries in
`.dev/scripts/recovery-core.ts` (`RESTORE_ACCEPTANCE_QUERIES`).

Object storage: apply the bucket configuration rendered by
`packages/server/src/blob-recovery.ts` — versioning enabled,
lifecycle noncurrent-version expiry never shorter than the blob GC
grace (7 days), cross-region replication with delete markers not
replicated — so a database restored to any point in the PITR window
still finds its blobs; `reconcileBlobRecovery` checks catalogue
against store contents (referenced-but-missing is broken, orphans
inside grace are kept).

## Limits (honest scope)

- Logical backup restore point = backup time; PITR covers the window
  between base backups as long as WAL archiving keeps up — archive
  failures and stale last-success alert via `db.observability`.
- One database per backup; roles/grants are not dumped (`--no-owner
  --no-acl`), so the target role must already exist.
- Backups are unencrypted files containing full database contents; store
  them with the same care as the database itself.
