/**
 * Missing-key recovery for i18next: when a key renders raw because the
 * registered bundle predates it (lazy chunk newer than the session's
 * locale bundle), reload the locale bundles once per key so the string
 * resolves and the dialog repaints. Calls carrying a defaultValue are
 * intentional fallbacks, not stale bundles, and never trigger a reload.
 * Form follows function.
 */

export type MissingKeyHandler = (
  lngs: readonly string[],
  namespace: string,
  key: string,
  fallbackValue: string,
) => void;

export function createMissingKeyReloader(reload: () => void): MissingKeyHandler {
  const attempted = new Set<string>();
  return (_lngs, _namespace, key, fallbackValue) => {
    // i18next passes the key itself as fallbackValue when the call
    // supplied no defaultValue; anything else is a deliberate fallback.
    if (fallbackValue !== key || attempted.has(key)) return;
    attempted.add(key);
    reload();
  };
}
