import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { BackupError } from './backup-core';

/**
 * Resolve a PostgreSQL client binary: explicit env override, then
 * `DOCKFLOW_PG_BIN_DIR`, then PATH. Missing binary = hard refusal.
 */
export function resolvePgBinary(
  name: 'pg_dump' | 'pg_restore',
  env: NodeJS.ProcessEnv = process.env,
): string {
  const override = env[name === 'pg_dump' ? 'DOCKFLOW_PG_DUMP' : 'DOCKFLOW_PG_RESTORE'];
  const candidates = [
    ...(override ? [override] : []),
    ...(env.DOCKFLOW_PG_BIN_DIR ? [path.join(env.DOCKFLOW_PG_BIN_DIR, name)] : []),
    name,
  ];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ['--version'], { encoding: 'utf8', env });
    if (probe.status === 0) return candidate;
  }
  throw new BackupError(
    `${name} not found (looked at: ${candidates.join(', ')}). ` +
      'Install the PostgreSQL client tools (e.g. postgresql-client, matching the server major version) ' +
      'or set DOCKFLOW_PG_BIN_DIR / DOCKFLOW_PG_DUMP / DOCKFLOW_PG_RESTORE. Refusing to produce an unverifiable backup.',
  );
}
