/**
 * Strangler shim: canonical implementation lives in @dockflow/lib
 * (shared by client and server); import from
 * '@dockflow/lib/caught-error/report-caught-error' in new code.
 */
export { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
