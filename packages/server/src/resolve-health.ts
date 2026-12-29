/**
 * Health contract for `GET /api/health` (and the tRPC `health`
 * procedure): the server is healthy only when its database answers.
 * A database that is unreachable or not configured reports
 * `ok: false` with HTTP 503, so every consumer keys on the same
 * truth — supervisors restart the stack, load balancers and CI
 * wait loops hold, remote-server probes refuse the switch.
 *
 * The body shape `{ ok, database }` is stable across versions:
 * a supervisor from before this contract (keying on `ok` alone or
 * on the HTTP status alone) still restarts an unhealthy new
 * server, and the current supervisor additionally checks
 * `database`, so a rolled-back server answering 200/`ok: true`
 * with `database: 'unreachable'` is still caught.
 */
export type DatabaseHealth = 'connected' | 'not-configured' | 'unreachable';

export interface HealthVerdict {
  ok: boolean;
  status: 200 | 503;
  database: DatabaseHealth;
}

export function resolveHealth(database: DatabaseHealth): HealthVerdict {
  const ok = database === 'connected';
  return { ok, status: ok ? 200 : 503, database };
}
