/**
 * Toast rules (UX §13), enforced at the one toast manager so every
 * call site inherits them:
 *
 * - Errors and warnings announce urgently (`priority: 'high'` is the
 *   primitive's assertive live region); everything else is polite.
 * - A toast carrying an action (Undo, Retry, Open…) never
 *   auto-dismisses: the choice stays until the user acts or closes
 *   it, instead of expiring under them after a few seconds.
 *
 * Explicit caller `priority`/`timeout` always wins. Pure; the input
 * object is never mutated.
 */
export interface ToastRuleOptions {
  type?: string | undefined;
  priority?: 'low' | 'high' | undefined;
  timeout?: number | undefined;
  actionProps?: unknown;
}

export function applyToastRules<T extends ToastRuleOptions>(
  options: T,
): T & { priority: 'low' | 'high'; timeout?: number } {
  const urgent = options.type === 'error' || options.type === 'warning';
  return {
    ...options,
    priority: options.priority ?? (urgent ? 'high' : 'low'),
    ...(options.actionProps !== undefined && options.timeout === undefined ? { timeout: 0 } : {}),
  };
}
