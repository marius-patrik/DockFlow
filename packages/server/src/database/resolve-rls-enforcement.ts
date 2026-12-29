import type { RlsEnforcementMode } from './rls-enforcement-types';

const MODES = ['off', 'warn', 'enforce'] as const;

/**
 * `DATABASE_RLS_ENFORCEMENT=off|warn|enforce`, default `warn`.
 *
 * An unrecognised value throws instead of falling back: a typo must
 * never silently downgrade an operator who asked for `enforce` to a
 * bypassable app role. Unset stays `warn` so existing single-role
 * installs keep running while reporting why RLS is bypassable;
 * flipping to `enforce` is the explicit switch after
 * `bun run db:roles -- --apply --write-env` provisions the roles.
 */
export function resolveRlsEnforcement(env: Record<string, string | undefined>): RlsEnforcementMode {
  const raw = env.DATABASE_RLS_ENFORCEMENT?.trim().toLowerCase();
  if (!raw) return 'warn';
  if ((MODES as readonly string[]).includes(raw)) return raw as RlsEnforcementMode;
  throw new Error(
    `DATABASE_RLS_ENFORCEMENT must be off, warn or enforce, got ${JSON.stringify(raw)}`,
  );
}
