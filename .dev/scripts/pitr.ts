/**
 * PITR CLI (#337): WAL archiving + point-in-time recovery.
 *
 *   bun .dev/scripts/pitr.ts config
 *   bun .dev/scripts/pitr.ts base-backup [--source-url URL] [--label L]
 *   bun .dev/scripts/pitr.ts restore --base DIR --target-dir DIR \
 *       --target time:<ISO>|lsn:<X/Y>|name:<point>|immediate [--port N] [--yes]
 *   bun .dev/scripts/pitr.ts prune [--yes]
 *   bun .dev/scripts/pitr.ts policy
 *   bun .dev/scripts/pitr.ts drill-status
 *
 * Configuration is environment-only (see pitr-core.ts): DOCKFLOW_PITR_DIR
 * is required; DOCKFLOW_PITR_WAL_DIR defaults to $DOCKFLOW_PITR_DIR/wal.
 * Restore/prune print their plan and touch nothing without --yes.
 * Runbook: .dev/ops/backup.md § PITR.
 */
import path from 'node:path';
import { executeBaseBackup } from './execute-base-backup';
import { executePitrPrune } from './execute-pitr-prune';
import { executePitrRestore } from './execute-pitr-restore';
import { parseDbUrl } from './parse-db-url';
import { parseRecoveryTarget } from './parse-recovery-target';
import { BackupError } from './pitr-core';
import { planPitrRestore } from './plan-pitr-restore';
import { readPitrPrunePlan } from './read-pitr-prune-plan';
import {
  evaluateDrillStatus,
  readDrillStatus,
  renderRecoveryPromise,
  resolveRecoveryPolicy,
} from './recovery-core';
import { renderPitrServerSettings } from './render-pitr-server-settings';
import { resolvePitrConfig } from './resolve-pitr-config';

function flag(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function main(): void {
  const [command, ...args] = process.argv.slice(2);
  const config = resolvePitrConfig(process.env);
  if (command === 'policy') {
    process.stdout.write(renderRecoveryPromise(resolveRecoveryPolicy(process.env, config)));
    return;
  }
  if (command === 'drill-status') {
    const statusPath = process.env.DOCKFLOW_RESTORE_DRILL_STATUS?.trim();
    if (!statusPath) {
      throw new BackupError('drill-status needs $DOCKFLOW_RESTORE_DRILL_STATUS');
    }
    const status = readDrillStatus(statusPath);
    const alerts = evaluateDrillStatus(status, resolveRecoveryPolicy(process.env, config));
    console.log(
      status
        ? `last restore drill: ${status.drill} ${status.ok ? 'ok' : 'FAILED'} at ${status.finishedAt}`
        : 'no restore drill recorded',
    );
    for (const alert of alerts) console.error(`alert: ${alert}`);
    if (alerts.length > 0) process.exit(1);
    return;
  }
  if (command === 'config') {
    process.stdout.write(renderPitrServerSettings(config));
    return;
  }
  if (command === 'base-backup') {
    const rawUrl = flag(args, '--source-url') ?? process.env.DATABASE_URL;
    if (!rawUrl) {
      throw new BackupError('base-backup needs --source-url or $DATABASE_URL');
    }
    const binDir = process.env.DOCKFLOW_PG_BIN_DIR?.trim();
    const manifest = executeBaseBackup({
      config,
      source: parseDbUrl(rawUrl, 'base-backup source'),
      label: flag(args, '--label'),
      pgBasebackupBin:
        process.env.DOCKFLOW_PG_BASEBACKUP?.trim() ||
        (binDir ? path.join(binDir, 'pg_basebackup') : undefined),
    });
    console.log(
      `base backup ok: ${manifest.label} (${manifest.bytes} bytes, starts at WAL ${manifest.startWalFile ?? 'unknown'})`,
    );
    return;
  }
  if (command === 'restore') {
    const base = flag(args, '--base');
    const targetDir = flag(args, '--target-dir');
    const target = flag(args, '--target');
    if (!base || !targetDir || !target) {
      throw new BackupError('restore needs --base DIR --target-dir DIR --target <target>');
    }
    const portRaw = flag(args, '--port');
    const plan = planPitrRestore({
      config,
      baseBackupDir: base,
      targetDir,
      target: parseRecoveryTarget(target),
      port: portRaw === undefined ? undefined : Number(portRaw),
    });
    console.log(`restore plan: ${plan.baseBackupDir} -> ${plan.targetDir}`);
    console.log(plan.recoverySettings);
    if (!args.includes('--yes')) {
      console.log('dry run: re-run with --yes to materialise the restore directory');
      return;
    }
    executePitrRestore(plan);
    console.log(
      `restore materialised: start PostgreSQL on ${plan.targetDir} to replay WAL and promote`,
    );
    return;
  }
  if (command === 'prune') {
    const plan = readPitrPrunePlan(config);
    console.log(
      `prune plan: keep ${plan.keepBaseBackups.length} base backup(s), ` +
        `remove ${plan.removeBaseBackups.length} base backup(s) and ${plan.removeWalFiles.length} WAL segment(s)`,
    );
    for (const entry of [...plan.removeBaseBackups, ...plan.removeWalFiles]) {
      console.log(`  remove ${entry}`);
    }
    if (!args.includes('--yes')) {
      console.log('dry run: re-run with --yes to delete');
      return;
    }
    const { removed } = executePitrPrune(plan);
    console.log(`prune ok: removed ${removed} item(s)`);
    return;
  }
  throw new BackupError(
    'usage: pitr.ts config|base-backup|restore|prune|policy|drill-status (see .dev/ops/backup.md § PITR)',
  );
}

try {
  main();
} catch (error) {
  console.error(`pitr failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
