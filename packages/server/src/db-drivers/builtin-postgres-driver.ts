import { getPool } from '@dockflow/client/db/index';
import { TRPCError } from '@trpc/server';
import type { Driver } from './driver-types';
import { PostgresDriver } from './postgres-driver';

let builtinDriver: PostgresDriver | undefined;

export function builtinPostgresDriver(): Driver {
  const poolInstance = getPool();
  if (!poolInstance) {
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: 'DATABASE_URL is not configured',
    });
  }
  builtinDriver ??= new PostgresDriver(poolInstance, false);
  return builtinDriver;
}
