import { resolveTelemetryLevel } from './resolve-telemetry-level';

/**
 * Whether a telemetry kind may be sent at a level: `off` sends
 * nothing, `error`/`crash` send only their own kind, `all` sends
 * everything. Dockflow has no telemetry sender yet; this predicate is
 * the contract a future sender reads.
 */
export function telemetryAllows(value: unknown, kind: 'error' | 'crash' | 'usage'): boolean {
  const level = resolveTelemetryLevel(value);
  if (level === 'all') return true;
  if (level === 'off') return false;
  return level === kind;
}
