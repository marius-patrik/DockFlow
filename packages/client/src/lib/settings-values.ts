/** Strangler shim: canonical implementation lives in @dockflow/lib/settings.
 * This must stay a re-export, never a copy: currentValues/listeners are
 * singletons. A client copy beside the lib copy (which the Preferences/
 * Appearance plugins write through) let the shell account-sync push its
 * stale record over a panel edit, so a density change applied live but
 * reverted on reload (book PR #1920 headless flow). */
export * from '@dockflow/lib/settings-values';

/** Legacy unkeyed localStorage key (account-scoped keys derive from it). */
export const LOCAL_KEY = 'dockflow-settings';
