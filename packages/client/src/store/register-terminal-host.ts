import { registerTerminalHost } from '@dockflow/plugin-terminal/components/terminal-host/register-terminal-host';
import i18n from '@/i18n';
import { useSession } from '@/lib/auth-client';
import { notifyBackgroundTask } from '@/lib/background-notifications/notify-background-task';
import { openBrowserTab } from '@/lib/browser-engine';
import { openTerminalSession } from '@/lib/layout/panels';
import { useAppStore } from '@/store/app-store';
import './register-shell-host';

/**
 * Register the client shell as the Terminal plugin's host (session,
 * shell actions, translation): the panel lives in
 * @dockflow/plugin-terminal and imports @dockflow/lib directly, never
 * the client. Imported by the panel registry loader before the
 * Terminal panel module, so registration happens before it renders.
 * The PTY WebSocket endpoint comes from the lib remote-servers
 * helper inside the panel.
 */
registerTerminalHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  translate: (key, options) => i18n.t(key, options ?? {}),
  activePanelId: () => useAppStore.getState().activePanelId,
  openBrowserTab: (url) => {
    openBrowserTab({ url });
  },
  openTerminalSession: (options) => {
    openTerminalSession(options);
  },
  notifyBackgroundTask: (input) => {
    notifyBackgroundTask(input);
  },
});
