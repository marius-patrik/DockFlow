import type { RestorePlan } from './backup-core';
import { connectionEnv } from './backup-core-connection-env';
import { runOrThrow } from './backup-core-run-or-throw';
import { buildPgRestoreArgs } from './build-pg-restore-args';
import { describeTarget } from './describe-target';
import { resolvePgBinary } from './resolve-pg-binary';

/** Execute a verified restore plan. Callers gate this behind `--yes`. */
export function executeRestore(plan: RestorePlan, env: NodeJS.ProcessEnv = process.env): void {
  const pgRestore = resolvePgBinary('pg_restore', env);
  runOrThrow(
    pgRestore,
    buildPgRestoreArgs(plan.target, plan.dumpPath),
    connectionEnv(plan.target),
    `pg_restore into ${describeTarget(plan.target)}`,
  );
}
