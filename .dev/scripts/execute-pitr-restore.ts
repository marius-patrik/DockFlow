import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import type { PitrRestorePlan } from './pitr-core';

/**
 * Materialise the restore: copy the base backup, drop stale runtime
 * files, write recovery settings + recovery.signal. Starting the
 * server on the target directory performs the replay and promotes.
 */
export function executePitrRestore(plan: PitrRestorePlan): { targetDir: string } {
  mkdirSync(plan.targetDir, { recursive: true });
  cpSync(plan.baseBackupDir, plan.targetDir, { recursive: true });
  // PostgreSQL requires 0700/0750 on the data directory.
  chmodSync(plan.targetDir, 0o700);
  for (const stale of [
    'postmaster.pid',
    'postmaster.opts',
    'backup_label.old',
    'tablespace_map.old',
  ]) {
    rmSync(path.join(plan.targetDir, stale), { force: true });
  }
  // WAL already inside the backup would shadow the archive; recovery
  // reads segments through restore_command.
  const pgWal = path.join(plan.targetDir, 'pg_wal');
  if (existsSync(pgWal)) {
    for (const entry of readdirSync(pgWal)) {
      if (/^[0-9A-F]{24}(\.partial)?$/.test(entry))
        rmSync(path.join(pgWal, entry), { force: true });
    }
  }
  writeFileSync(path.join(plan.targetDir, 'postgresql.auto.conf'), plan.recoverySettings, {
    mode: 0o600,
  });
  writeFileSync(path.join(plan.targetDir, 'recovery.signal'), '');
  return { targetDir: plan.targetDir };
}
