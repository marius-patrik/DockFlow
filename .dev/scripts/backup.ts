/**
 * Create a verified PostgreSQL backup (#341). See .dev/ops/backup.md.
 *
 *   bun .dev/scripts/backup.ts --out /path/to/backups
 *   bun .dev/scripts/backup.ts --source-url postgres://user:pass@host:5432/db --out /path
 *
 * Source defaults to $DATABASE_URL; output dir to $DOCKFLOW_BACKUP_DIR.
 * Both must be set explicitly — there is no guessed default target.
 * Writes `<dump>` + `<dump>.manifest.json` (SHA-256, source, TOC count).
 */
import { BackupError } from './backup-core';
import { createBackup } from './create-backup';
import { describeTarget } from './describe-target';
import { parseDbUrl } from './parse-db-url';
import { parseFlags } from './parse-flags';

function main(): void {
  const flags = parseFlags(process.argv.slice(2), {
    'source-url': 'value',
    out: 'value',
    help: 'boolean',
  });
  if (flags.help) {
    console.log(
      'usage: bun .dev/scripts/backup.ts [--source-url URL] --out DIR\n' +
        '  source: --source-url or $DATABASE_URL (required)\n' +
        '  out:    --out or $DOCKFLOW_BACKUP_DIR (required, never overwritten)',
    );
    return;
  }
  const sourceRaw = (flags['source-url'] as string | undefined) ?? process.env.DATABASE_URL;
  if (!sourceRaw) {
    throw new BackupError('no source database: pass --source-url or set DATABASE_URL');
  }
  const outDir = (flags.out as string | undefined) ?? process.env.DOCKFLOW_BACKUP_DIR;
  if (!outDir) {
    throw new BackupError(
      'no output directory: pass --out or set DOCKFLOW_BACKUP_DIR (refusing to guess where backups live)',
    );
  }
  const source = parseDbUrl(sourceRaw, 'source URL');
  const created = createBackup({ source, outDir });
  console.log(`backup ok: ${describeTarget(source)}`);
  console.log(`  dump:     ${created.dumpPath} (${created.manifest.bytes} bytes)`);
  console.log(`  manifest: ${created.manifestPath}`);
  console.log(`  sha256:   ${created.manifest.sha256}`);
  console.log(
    `  toc:      ${created.manifest.tocEntries} entries (${created.manifest.pgDumpVersion})`,
  );
}

try {
  main();
} catch (error) {
  console.error(`backup failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
