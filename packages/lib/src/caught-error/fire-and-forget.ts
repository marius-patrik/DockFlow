import { reportCaughtError } from './report-caught-error';

/**
 * Fire-and-forget with a safety net (silent-catch triage): the caller does
 * not await `promise`, and a rejection is reported with context
 * instead of surfacing as an unhandled rejection or being swallowed
 * by `.catch(() => undefined)`. The work itself is unchanged. A
 * `void` result is accepted for call sites whose handler may or may
 * not return a promise (omnibar submit contributions).
 */
export function fireAndForget(context: string, promise: PromiseLike<unknown> | void): void {
  void Promise.resolve(promise).catch((error: unknown) => {
    reportCaughtError(context, error);
  });
}
