import { mkdirSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { badRequest } from './bad-request';

/** SQLite files live under <project>/data — never arbitrary FS paths. */
export function resolveSqlitePath(filePath: string): string {
  const dataDir = resolve(process.cwd(), 'data');
  const resolved = resolve(dataDir, filePath);
  if (resolved !== dataDir && !resolved.startsWith(dataDir + sep)) {
    throw badRequest('SQLite file must be inside the project data/ directory');
  }
  if (!/\.(db|sqlite|sqlite3)$/i.test(resolved)) {
    throw badRequest('SQLite file must end in .db, .sqlite or .sqlite3');
  }
  mkdirSync(dirname(resolved), { recursive: true });
  return resolved;
}
