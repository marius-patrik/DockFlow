/**
 * Restore a verified PostgreSQL backup (#341, #337). See .dev/ops/backup.md.
 *
 *   # Verify everything, touch nothing:
 *   bun .dev/scripts/restore.ts --manifest /path/dockflow-db-….dump.manifest.json \
 *     --target-url postgres://user:pass@host:5432/restore_db --dry-run
 *
 *   # Actually restore (drops/recreates the dumped objects in the target):
 *   bun .dev/scripts/restore.ts --manifest … --target-url … --yes
 *
 * Target defaults to $RESTORE_DATABASE_URL (never $DATABASE_URL).
 * Refuses: missing --yes, checksum/size/TOC mismatch, system databases,
 * and restoring onto the database the backup was taken from
 * (--allow-same-target overrides that one guard for in-place restores).
 */
import { BackupError } from './backup-core';
import { describeTarget } from './describe-target';
import { executeRestore } from './execute-restore';
import { parseDbUrl } from './parse-db-url';
import { parseFlags } from './parse-flags';
import { planRestore } from './plan-restore';
import { targetFingerprint } from './target-fingerprint';

function main(): void {
  const flags = parseFlags(process.argv.slice(2), {
    manifest: 'value',
    'target-url': 'value',
    yes: 'boolean',
    'dry-run': 'boolean',
    'allow-same-target': 'boolean',
    help: 'boolean',
  });
  if (flags.help) {
    console.log(
      'usage: bun .dev/scripts/restore.ts --manifest FILE [--target-url URL] (--dry-run | --yes) [--allow-same-target]\n' +
        '  target: --target-url or $RESTORE_DATABASE_URL (required; DATABASE_URL is never used)',
    );
    return;
  }
  const manifestPath = flags.manifest as string | undefined;
  if (!manifestPath) throw new BackupError('pass --manifest <dump>.manifest.json');
  const targetRaw = (flags['target-url'] as string | undefined) ?? process.env.RESTORE_DATABASE_URL;
  if (!targetRaw) {
    throw new BackupError(
      'no target database: pass --target-url or set RESTORE_DATABASE_URL (DATABASE_URL is deliberately not used)',
    );
  }
  if (!flags['dry-run'] && !flags.yes) {
    throw new BackupError('refusing to restore without --yes (use --dry-run to verify only)');
  }
  const target = parseDbUrl(targetRaw, 'target URL');
  const plan = planRestore({
    manifestPath,
    target,
    allowSameTarget: flags['allow-same-target'] === true,
  });
  console.log(
    `verified: ${plan.manifest.file} (${plan.manifest.bytes} bytes, sha256 ok, ` +
      `${plan.manifest.tocEntries} TOC entries, taken ${plan.manifest.createdAt} ` +
      `from ${targetFingerprint(plan.manifest.source)})`,
  );
  if (flags['dry-run']) {
    console.log(`dry-run: would restore into ${describeTarget(target)} — nothing touched`);
    return;
  }
  if (flags['allow-same-target']) {
    console.log('warning: --allow-same-target set; restoring in place over the source database');
  }
  executeRestore(plan);
  console.log(`restore ok: ${plan.manifest.file} -> ${describeTarget(target)}`);
}

try {
  main();
} catch (error) {
  console.error(`restore failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
