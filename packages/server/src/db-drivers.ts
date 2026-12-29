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
export { builtinPostgresDriver } from './db-drivers/builtin-postgres-driver';
export { cachedDriver } from './db-drivers/cached-driver';
export { createDriver } from './db-drivers/create-driver';
export { decryptPassword } from './db-drivers/decrypt-password';
export { MAX_LIMIT } from './db-drivers/driver-limits';
export type {
  ConnectionConfig,
  Driver,
} from './db-drivers/driver-types';
export { encryptPassword } from './db-drivers/encrypt-password';
export { evictDriver } from './db-drivers/evict-driver';
