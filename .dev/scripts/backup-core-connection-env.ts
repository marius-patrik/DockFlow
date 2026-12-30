import type { DbTarget } from './backup-core';

export function connectionEnv(t: DbTarget): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  // Never inherit an ambient PGPASSWORD for a different database.
  delete env.PGPASSWORD;
  if (t.password !== null) env.PGPASSWORD = t.password;
  if (t.sslMode !== null) env.PGSSLMODE = t.sslMode;
  if (t.connectTimeoutSec !== null) env.PGCONNECT_TIMEOUT = String(t.connectTimeoutSec);
  return env;
}
