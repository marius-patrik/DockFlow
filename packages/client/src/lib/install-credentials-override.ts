import { sendBrowserCommand } from './send-browser-command';

/** Install the navigator.credentials override in a proxied document. */
export function installCredentialsOverride(
  iframe: HTMLIFrameElement | null,
  source?: string,
): Promise<{ installed: boolean } | null> {
  return sendBrowserCommand(iframe, 'credentials-install', source ? { source } : {});
}
