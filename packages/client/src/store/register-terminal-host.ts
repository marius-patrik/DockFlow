import { openBrowserTab } from '@dockflow/plugin-browser/functions/browser-engine';
import { registerTerminalHost } from '@dockflow/plugin-terminal/components/terminal-host/register-terminal-host';
import i18n from '@/i18n';
import { useSession } from '@/lib/auth-client';
import { notifyBackgroundTask } from '@/lib/background-notifications/notify-background-task';
import type { PanelId } from '@/lib/layout/panel-ids';
import { openTerminalSession } from '@/lib/layout/panels';
import './register-shell-host';

/**
 * Register the client shell as the Terminal plugin's host (session,
 * imperative translation, background-task notification, browser-tab
 * opening, new-session tabs): the Terminal panel lives in
 * @dockflow/plugin-terminal and imports @dockflow/lib directly,
 * never the client. Imported by the panel registry loaders before
 * the Terminal panel module, so registration happens before it
 * renders.
 */
registerTerminalHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  translate: (key, options) => (options ? i18n.t(key, options) : i18n.t(key)),
  notifyBackgroundTask: (input) =>
    notifyBackgroundTask({ ...input, panelId: input.panelId as PanelId }),
  openBrowserTab,
  openTerminalSession: (options) => {
    openTerminalSession(options);
  },
});
