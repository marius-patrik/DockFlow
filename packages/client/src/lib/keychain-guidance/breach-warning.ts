import { shouldCheckBreach } from './should-check-breach';

/** Verdict for the in-editor breach warning (TODO row 65). */

export type BreachWarningVerdict =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'clean'; count: 0 }
  | { state: 'breached'; count: number };

/**
 * Resolve what the editor shows for `password` given the last completed
 * check. A result for a different (earlier) password reads as checking, so
 * a stale clean/breached verdict never attaches to the current password.
 */
export function breachWarningVerdict(
  password: string,
  result: { password: string; count: number } | null,
): BreachWarningVerdict {
  if (!shouldCheckBreach(password)) return { state: 'idle' };
  if (!result || result.password !== password) return { state: 'checking' };
  return result.count > 0
    ? { state: 'breached', count: result.count }
    : { state: 'clean', count: 0 };
}
