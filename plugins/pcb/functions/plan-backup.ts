import type { BackupPlan } from './project-lifecycle';

/** Rotating backups on save: `<file>.bak-<yyyymmdd-hhmmss>`, keep N. */
export function planBackup(
  path: string,
  existingBackups: string[],
  keep: number,
  now: Date,
): BackupPlan {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const create = `${path}.bak-${stamp}`;
  const sorted = [...existingBackups].sort().reverse();
  const prune = sorted.slice(Math.max(0, keep - 1));
  return { create, prune };
}
