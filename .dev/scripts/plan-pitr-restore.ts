import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { BackupError } from './backup-core';
import type { PitrConfig, PitrRestorePlan, RecoveryTarget } from './pitr-core';
import { renderRecoverySettings } from './render-recovery-settings';

export function planPitrRestore(input: {
  config: PitrConfig;
  baseBackupDir: string;
  targetDir: string;
  target: RecoveryTarget;
  port?: number | undefined;
}): PitrRestorePlan {
  const baseBackupDir = path.resolve(input.baseBackupDir);
  const targetDir = path.resolve(input.targetDir);
  if (!existsSync(path.join(baseBackupDir, 'backup_label'))) {
    throw new BackupError(`base backup has no backup_label: ${baseBackupDir}`);
  }
  if (!existsSync(input.config.walDir)) {
    throw new BackupError(`WAL archive directory does not exist: ${input.config.walDir}`);
  }
  for (const protectedDir of [input.config.baseDir, input.config.walDir, baseBackupDir]) {
    if (targetDir === protectedDir || targetDir.startsWith(protectedDir + path.sep)) {
      throw new BackupError(
        `restore target must be outside the backup/archive trees: ${targetDir}`,
      );
    }
  }
  if (existsSync(targetDir) && readdirSync(targetDir).length > 0) {
    throw new BackupError(`restore target directory is not empty: ${targetDir}`);
  }
  if (
    input.port !== undefined &&
    (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535)
  ) {
    throw new BackupError(`restore port must be in [1, 65535], got: ${input.port}`);
  }
  return {
    baseBackupDir,
    targetDir,
    walDir: input.config.walDir,
    target: input.target,
    recoverySettings: renderRecoverySettings({
      walDir: input.config.walDir,
      target: input.target,
      port: input.port,
    }),
  };
}
