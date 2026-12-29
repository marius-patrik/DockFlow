/**
 * Connection budget (database.md §16): every app instance holds its
 * pool plus one dedicated LISTEN connection; the migrator and an
 * admin reserve sit outside that. The total must stay under the
 * server's `max_connections`, with active server connections in the
 * ~16–64 band — past that, PgBouncer transaction mode
 * (`DATABASE_POOL_MODE=pgbouncer-transaction`) fronts the app pool
 * instead of raising per-instance pools.
 */
export interface PoolBudget {
  instances: number;
  perInstance: number;
  migrator: number;
  adminReserve: number;
  total: number;
  maxConnections: number;
  headroom: number;
  withinBudget: boolean;
  needsPooler: boolean;
}

export function poolBudget(input: {
  instances: number;
  poolMax: number;
  maxConnections: number;
  migrator?: number;
  adminReserve?: number;
}): PoolBudget {
  const instances = Math.max(1, Math.floor(input.instances));
  const perInstance = Math.max(1, Math.floor(input.poolMax)) + 1; // + LISTEN
  const migrator = input.migrator ?? 2;
  const adminReserve = input.adminReserve ?? 3;
  const total = instances * perInstance + migrator + adminReserve;
  return {
    instances,
    perInstance,
    migrator,
    adminReserve,
    total,
    maxConnections: input.maxConnections,
    headroom: input.maxConnections - total,
    withinBudget: total < input.maxConnections,
    needsPooler: total >= input.maxConnections || instances * perInstance > 64,
  };
}
