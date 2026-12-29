import { getPool } from '@dockflow/client/db/index';
import { classifyRlsEnforcement } from './classify-rls-enforcement';
import { collectRlsEnforcementFacts } from './collect-rls-enforcement-facts';
import { resolveRlsEnforcement } from './resolve-rls-enforcement';
import type { RlsEnforcement } from './rls-enforcement-types';

const PROVISION_HINT =
  'provision the non-owner app role with `bun run db:roles -- --apply --write-env` ' +
  '(host action, .dev/ops/README.md § RLS enforcement), restart, or set ' +
  'DATABASE_RLS_ENFORCEMENT=warn|off explicitly';

/**
 * Startup gate for the app non-owner RLS enforcement switch.
 *
 * - `off`: no probe (explicit single-user opt-out).
 * - `warn` (default): probe and log every bypass reason; the server
 *   still starts, so existing single-role installs are never broken
 *   by an update.
 * - `enforce`: refuse to start unless the app pool is provably the
 *   configured non-owner NOBYPASSRLS app role with FORCE RLS on the
 *   workspace tables. An unreachable database also refuses: serving
 *   traffic whose isolation cannot be proven is the failure this
 *   switch exists to prevent.
 */
export async function assertRlsEnforcement(
  env: Record<string, string | undefined> = process.env,
): Promise<RlsEnforcement | null> {
  const mode = resolveRlsEnforcement(env);
  if (mode === 'off') return null;
  const pool = getPool();
  if (!pool) {
    if (mode === 'enforce') {
      throw new Error(`DATABASE_RLS_ENFORCEMENT=enforce but DATABASE_URL is not configured`);
    }
    return null;
  }
  let enforcement: RlsEnforcement;
  try {
    enforcement = classifyRlsEnforcement(await collectRlsEnforcementFacts(pool, env), mode);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (mode === 'enforce') {
      throw new Error(
        `DATABASE_RLS_ENFORCEMENT=enforce but RLS state could not be verified (${message}); ${PROVISION_HINT}`,
      );
    }
    console.warn(`[dockflow] RLS enforcement check skipped (warn): ${message}`);
    return null;
  }
  if (enforcement.enforced) {
    console.log(
      '[dockflow] RLS enforcement: app role is non-owner NOBYPASSRLS, workspace RLS forced',
    );
    return enforcement;
  }
  const summary = `RLS is bypassable by the app connection: ${enforcement.details.join('; ')}`;
  if (mode === 'enforce') {
    throw new Error(
      `DATABASE_RLS_ENFORCEMENT=enforce refused startup — ${summary}. ${PROVISION_HINT}`,
    );
  }
  console.warn(`[dockflow] ${summary}. ${PROVISION_HINT}`);
  return enforcement;
}
