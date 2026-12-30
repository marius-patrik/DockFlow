/**
 * Strangler shim: canonical implementation lives in @dockflow/lib
 * (shared by client and server); import from
 * '@dockflow/lib/caught-error/ignore-caught-error' in new code.
 */
export { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
