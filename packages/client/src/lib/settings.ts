/** Strangler shim: canonical implementation lives in @dockflow/lib/settings.
 * This must stay a re-export, never a copy: currentValues/listeners are
 * singletons. A client copy beside the lib copy (which the Preferences/
 * Appearance plugins write through) let the shell account-sync push its
 * stale record over a panel edit, so a density change applied live but
 * reverted on reload (book PR #1920 headless flow). */
import '../store/register-shell-host';
import { registerShellHost } from '@dockflow/lib/shell-host/register-shell-host';
import i18n, { ensureLanguage } from '@/i18n';

registerShellHost({
  language: () => i18n.language,
  ensureLanguage,
});

export * from '@dockflow/lib/settings';
