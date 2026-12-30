import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { BackupError, type DbTarget } from './backup-core';
import { parseBackupLabel } from './parse-backup-label';
import type { BaseBackupManifest, PitrConfig } from './pitr-core';
import { planBaseBackup } from './plan-base-backup';

function dirBytes(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirBytes(full) : statSync(full).size;
  }
  return total;
}

export function executeBaseBackup(input: {
  config: PitrConfig;
  source: DbTarget;
  label?: string | undefined;
  now?: Date | undefined;
  pgBasebackupBin?: string | undefined;
}): BaseBackupManifest {
  const plan = planBaseBackup(input);
  mkdirSync(input.config.baseDir, { recursive: true });
  mkdirSync(input.config.walDir, { recursive: true });
  const startedAt = new Date();
  const [bin, ...args] = plan.argv;
  const result = spawnSync(bin as string, args, {
    encoding: 'utf8',
    env: {
      ...process.env,
      ...(input.source.password ? { PGPASSWORD: input.source.password } : {}),
      ...(input.source.sslMode ? { PGSSLMODE: input.source.sslMode } : {}),
    },
  });
  if (result.status !== 0) {
    rmSync(plan.targetDir, { recursive: true, force: true });
    throw new BackupError(
      `pg_basebackup failed (exit ${result.status}): ${(result.stderr || result.stdout || '').trim()}` +
        '\nInstall postgresql-client matching the server, or set DOCKFLOW_PG_BIN_DIR.',
    );
  }
  const labelPath = path.join(plan.targetDir, 'backup_label');
  if (!existsSync(labelPath)) {
    throw new BackupError(`base backup has no backup_label: ${plan.targetDir}`);
  }
  const { startWalFile } = parseBackupLabel(readFileSync(labelPath, 'utf8'));
  const manifest: BaseBackupManifest = {
    kind: 'dockflow-pitr-base-backup',
    version: 1,
    label: plan.label,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    source: {
      host: input.source.host,
      port: input.source.port,
      user: input.source.user,
      database: input.source.database,
    },
    walDir: input.config.walDir,
    startWalFile,
    bytes: dirBytes(plan.targetDir),
  };
  const tmp = `${plan.manifestPath}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, plan.manifestPath);
  return manifest;
}
