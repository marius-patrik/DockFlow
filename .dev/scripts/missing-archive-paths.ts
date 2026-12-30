import { existsSync } from 'node:fs';
import path from 'node:path';
import { REQUIRED_ARCHIVE_PATHS } from './package-server';

/** Staged paths from REQUIRED_ARCHIVE_PATHS absent under `staging`. */
export function missingArchivePaths(staging: string): string[] {
  return REQUIRED_ARCHIVE_PATHS.filter((entry) => !existsSync(path.join(staging, entry)));
}
