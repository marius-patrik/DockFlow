import { BackupError, type DbTarget, SUPPORTED_PARAMS } from './backup-core';

/** Parse a postgres:// URL strictly; unknown query params are refused. */
export function parseDbUrl(raw: string, label: string): DbTarget {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BackupError(`${label} is not a valid URL`);
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new BackupError(`${label} must use postgres:// or postgresql://`);
  }
  for (const key of url.searchParams.keys()) {
    if (!SUPPORTED_PARAMS.has(key)) {
      throw new BackupError(
        `${label} query parameter "${key}" is not supported (supported: sslmode, connect_timeout)`,
      );
    }
  }
  const host = decodeURIComponent(url.hostname);
  if (!host) throw new BackupError(`${label} has no host; an explicit host is required`);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!database || database.includes('/')) {
    throw new BackupError(`${label} must name exactly one database in its path`);
  }
  const user = decodeURIComponent(url.username);
  if (!user) throw new BackupError(`${label} has no user`);
  const port = url.port ? Number(url.port) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new BackupError(`${label} has an invalid port`);
  }
  const timeoutRaw = url.searchParams.get('connect_timeout');
  const connectTimeoutSec = timeoutRaw === null ? null : Number(timeoutRaw);
  if (
    connectTimeoutSec !== null &&
    (!Number.isInteger(connectTimeoutSec) || connectTimeoutSec < 1)
  ) {
    throw new BackupError(`${label} connect_timeout must be a positive integer`);
  }
  return {
    host,
    port,
    user,
    database,
    password: url.password ? decodeURIComponent(url.password) : null,
    sslMode: url.searchParams.get('sslmode'),
    connectTimeoutSec,
  };
}
