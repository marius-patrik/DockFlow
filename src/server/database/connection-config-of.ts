import { type ConnectionConfig, decryptPassword } from '../db-drivers';
import type { ConnectionRow } from './connection-row';

export function connectionConfigOf(row: ConnectionRow): ConnectionConfig {
  return {
    engine: row.engine as ConnectionConfig['engine'],
    host: row.host,
    port: row.port,
    database: row.database,
    username: row.username,
    password: row.passwordEncrypted ? decryptPassword(row.passwordEncrypted) : null,
    ssl: row.ssl,
    filePath: row.filePath,
  };
}
