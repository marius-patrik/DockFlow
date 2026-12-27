/**
 * Database drivers for the Database panel: Postgres, MySQL/MariaDB and
 * SQLite behind one interface. Identifiers are validated against the
 * engine's catalog and always quoted; values are always parameterised.
 * The raw-SQL surface (query) enforces read-only mode in the engine itself.
 */

/**
 * Migration barrel: implementations live one function/class per file in
 * `./db-drivers/`; importers keep this stable path.
 */
export { assertIdent } from './db-drivers/assert-ident';
export { badRequest } from './db-drivers/bad-request';
export { builtinPostgresDriver } from './db-drivers/builtin-postgres-driver';
export { cachedDriver } from './db-drivers/cached-driver';
export { COLUMN_TYPES } from './db-drivers/column-types';
export { createDriver } from './db-drivers/create-driver';
export { decryptPassword } from './db-drivers/decrypt-password';
export { MAX_LIMIT } from './db-drivers/driver-limits';
export type {
  ColumnInput,
  ColumnMeta,
  ConnectionConfig,
  Driver,
  Engine,
  QueryOptions,
  QueryOutput,
  RowsInput,
} from './db-drivers/driver-types';
export { encryptPassword } from './db-drivers/encrypt-password';
export { engineError } from './db-drivers/engine-error';
export { evictDriver } from './db-drivers/evict-driver';
export { jsonSafe } from './db-drivers/json-safe';
export { jsonSafeRow } from './db-drivers/json-safe-row';
export { resolveSqlitePath } from './db-drivers/resolve-sqlite-path';
