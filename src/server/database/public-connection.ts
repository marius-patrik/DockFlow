import type { ConnectionConfig } from '../db-drivers';
import type { ConnectionRow } from './connection-row';

export function publicConnection(row: ConnectionRow) {
  return {
    id: row.id,
    name: row.name,
    engine: row.engine as ConnectionConfig['engine'],
    host: row.host,
    port: row.port,
    database: row.database,
    username: row.username,
    hasPassword: Boolean(row.passwordEncrypted),
    ssl: row.ssl,
    filePath: row.filePath,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
