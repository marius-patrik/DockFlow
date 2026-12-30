/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell extraction enabling diagram components move). Import from
 * '@dockflow/lib/settings' in new code. Side effects register the
 * client shell host (app store + i18n) the lib engine runs against. */
import '../store/register-shell-host';
import { registerShellHost } from '@dockflow/lib/shell-host/register-shell-host';
import i18n, { ensureLanguage } from '@/i18n';

registerShellHost({
  language: () => i18n.language,
  ensureLanguage,
});

export * from '@dockflow/lib/settings';
