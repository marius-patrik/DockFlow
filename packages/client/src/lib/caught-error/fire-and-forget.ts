/**
 * Strangler shim: canonical implementation lives in @dockflow/lib
 * (shared by client and server); import from
 * '@dockflow/lib/caught-error/fire-and-forget' in new code.
 */
export { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
