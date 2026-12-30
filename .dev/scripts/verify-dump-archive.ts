import { BackupError } from './backup-core';
import { runOrThrow } from './backup-core-run-or-throw';
import { countTocEntries } from './count-toc-entries';

/** Verify a dump parses as a pg_dump archive; returns its TOC entry count. */
export function verifyDumpArchive(pgRestore: string, dumpFile: string): number {
  const toc = countTocEntries(
    runOrThrow(pgRestore, ['--list', dumpFile], process.env, 'pg_restore --list'),
  );
  if (toc <= 0) throw new BackupError(`dump ${dumpFile} has an empty table of contents`);
  return toc;
}
