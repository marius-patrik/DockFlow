/**
 * Database field of a `/api/health` body, normalised to a boolean:
 * the server reports `'connected' | 'not-configured' |
 * 'unreachable'`, older deployments may report a boolean. Only a
 * proven-connected database is `true`; an unreported or unknown
 * value is `null` (unproven, never a silent pass). Checking this
 * field — not just `ok`/HTTP status — keeps probes honest against
 * a rolled-back server that answers 200/`ok: true` while its
 * database is unreachable.
 */
export function parseHealthDatabase(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 'connected') return true;
  if (value === 'unreachable' || value === 'not-configured') return false;
  return null;
}
