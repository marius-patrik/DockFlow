import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import mysql from 'mysql2/promise';
import { Pool } from 'pg';
import { badRequest } from './bad-request';
import type { ConnectionConfig, Driver } from './driver-types';
import { MysqlDriver } from './mysql-driver';
import { PostgresDriver } from './postgres-driver';
import { SqliteDriver } from './sqlite-driver';

export function createDriver(config: ConnectionConfig): Driver {
  switch (config.engine) {
    case 'postgres':
      return new PostgresDriver(
        new Pool({
          host: config.host ?? '127.0.0.1',
          port: config.port ?? 5432,
          database: config.database ?? 'postgres',
          user: config.username ?? undefined,
          password: config.password ?? undefined,
          ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
          max: 5,
          connectionTimeoutMillis: 10_000,
        }),
        true,
      );
    case 'mysql':
      return new MysqlDriver(
        mysql.createPool(
          omitUndefined({
            host: config.host ?? '127.0.0.1',
            port: config.port ?? 3306,
            database: config.database ?? undefined,
            user: config.username ?? undefined,
            password: config.password ?? undefined,
            ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
            connectionLimit: 5,
            connectTimeout: 10_000,
            // Write-mode console only; read-only queries use a dedicated
            // single-statement connection (see MysqlDriver.query).
            multipleStatements: true,
          }),
        ),
        config,
      );
    case 'sqlite':
      if (!config.filePath) throw badRequest('SQLite connection needs a file path');
      return new SqliteDriver(config.filePath);
  }
}
