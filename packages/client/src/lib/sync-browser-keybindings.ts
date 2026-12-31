import { sendBrowserCommand } from './send-browser-command';

/**
 * Tell a proxied document which shell keybindings to forward to the panel
 * (keydowns inside the iframe never reach the parent, so Cmd+J etc. would
 * be dead while a page is focused). The page preventDefaults only synced
 * bindings and posts them back as 'keybinding' events.
 */
export function syncBrowserKeybindings(
  iframe: HTMLIFrameElement | null,
  bindings: string[],
): Promise<{ synced: number } | null> {
  return sendBrowserCommand(iframe, 'keybindings-sync', { bindings });
}
