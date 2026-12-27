import { builtinPostgresDriver, cachedDriver, type Driver } from '../db-drivers';
import { connectionConfigOf } from './connection-config-of';
import { ownedConnection } from './owned-connection';
import { routeConnectionConfig } from './route-connection-config';

export async function resolveDatabaseDriver(
  userId: string,
  id: number | null | undefined,
): Promise<Driver> {
  if (!id) return builtinPostgresDriver();
  const row = await ownedConnection(userId, id);
  const routed = await routeConnectionConfig(userId, connectionConfigOf(row));
  return cachedDriver(`${row.id}:${row.updatedAt.getTime()}:${routed.cacheSuffix}`, routed.config);
}
