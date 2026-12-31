import path from 'node:path';
import type { ConnectionConfig } from '../db-drivers';
import { activeHost } from '../hosts/active-host';
import { ensureDbForward } from '../hosts/ensure-db-forward';
import { fetchRemoteToCache } from '../hosts/fetch-remote-to-cache';
import { isLoopbackDbHost } from '../hosts/is-loopback-db-host';

/**
 * SSH slice 4: on a selected SSH host, a loopback Postgres/MySQL
 * connection is that host's database, reached through an ssh -L
 * forward; a SQLite file path is a file on that host, materialised
 * to a local snapshot cache (writes land in the snapshot). Local and
 * non-loopback connections keep the direct path.
 */
export async function routeConnectionConfig(
  userId: string,
  config: ConnectionConfig,
): Promise<{ config: ConnectionConfig; cacheSuffix: string }> {
  const host = await activeHost(userId);
  if (host.kind !== 'ssh') return { config, cacheSuffix: 'local' };
  if (config.engine === 'sqlite') {
    if (!config.filePath) return { config, cacheSuffix: `ssh:${host.id}` };
    const fetched = await fetchRemoteToCache(host, config.filePath, {
      cacheDir: path.join(process.cwd(), 'data', 'db-cache'),
      maxBytes: 2 * 1024 * 1024 * 1024,
    });
    return {
      config: { ...config, filePath: fetched.abs },
      cacheSuffix: `ssh:${host.id}:${fetched.mtimeMs}:${fetched.size}`,
    };
  }
  if (!isLoopbackDbHost(config.host)) return { config, cacheSuffix: 'direct' };
  const remotePort = config.port ?? (config.engine === 'mysql' ? 3306 : 5432);
  const localPort = await ensureDbForward(userId, host, remotePort);
  return {
    config: { ...config, host: '127.0.0.1', port: localPort },
    cacheSuffix: `ssh:${host.id}:${localPort}`,
  };
}
