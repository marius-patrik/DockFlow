import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { classifyDeepLink } from '@/lib/deep-links/classify-deep-link';
import { parseDockflowLink } from '@/lib/deep-links/parse-dockflow-link';
import { registerWebProtocolHandler } from '@/lib/deep-links/register-web-protocol-handler';
import { resolveDeepLinkConfirmation } from '@/lib/deep-links/resolve-deep-link-confirmation';
import { detectShellKind } from '@/lib/detect-shell-kind';
import { openPanel } from '@/lib/layout';
import { requestSettingsTab } from '@/lib/palette/settings-tab-request';
import { useSetting } from '@/lib/settings';
import { useTRPCClient } from '@/lib/trpc';

/**
 * Deep-link executor (PLAN row 81): `dockflow://action/…` (dispatched as
 * `dockflow:deep-link` by the native/web handler) and `/link/…` on the
 * current host resolve here. Read actions run immediately; write actions
 * confirm first when `general.deepLinkWriteConfirmation` is on (default),
 * showing the decoded input; gated actions always confirm. The link is
 * stripped from the address bar so inputs never linger in history. On
 * mount the host also registers the `web+dockflow:` protocol handler
 * where the browser allows it (PLAN row 50), so scheme links open this
 * client on the current host; the handler lands here as `?deepLink=…`
 * and unwraps through the same flow.
 */
export function DeepLinkHost() {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const confirmWrites = useSetting<boolean>('general.deepLinkWriteConfirmation') !== false;
  const stateRef = useRef({ confirmWrites, client, t });
  stateRef.current = { confirmWrites, client, t };

  useEffect(() => {
    const run = async (raw: string) => {
      const { confirmWrites: confirm, client: trpc, t: translate } = stateRef.current;
      let link: ReturnType<typeof parseDockflowLink>;
      try {
        link = parseDockflowLink(raw);
      } catch (error) {
        toast.error(
          translate('deepLink.refused', {
            reason: error instanceof Error ? error.message : String(error),
          }),
        );
        return;
      }
      const decision = resolveDeepLinkConfirmation(classifyDeepLink(link.path), confirm);
      if (decision !== 'run') {
        const approved = await requestConfirm({
          title: translate('deepLink.confirmTitle'),
          description: translate('deepLink.confirmBody', {
            action: link.path,
            input: JSON.stringify(link.input),
          }),
          actionLabel: translate('deepLink.run'),
          cancelLabel: translate('deepLink.cancel'),
          destructive: decision === 'confirm-gated',
        });
        if (!approved) return;
      }
      try {
        await executeDeepLink(link.path, link.input, trpc as unknown as Record<string, unknown>);
        toast.success(translate('deepLink.done', { action: link.path }));
      } catch (error) {
        toast.error(
          translate('deepLink.failed', {
            action: link.path,
            reason: error instanceof Error ? error.message : String(error),
          }),
        );
      }
    };
    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail === 'string') void run(detail);
    };
    window.addEventListener('dockflow:deep-link', onEvent);
    // Browser-owned prompt/permission: a refused or unsupported
    // registration leaves the HTTPS /link/… spelling as the fallback.
    registerWebProtocolHandler(window.navigator, window.location.origin);
    const handlerLink = new URLSearchParams(window.location.search).get('deepLink');
    if (handlerLink) {
      window.history.replaceState(null, '', '/');
      fireAndForget('open deep link', run(handlerLink));
    } else if (window.location.pathname.startsWith('/link/')) {
      const raw = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', '/');
      fireAndForget('open deep link', run(raw));
    } else if (window.location.pathname === '/link-handler') {
      // web+dockflow handler fallback: open inside this client,
      // against the current host; a missing/garbled url refuses.
      const raw = new URLSearchParams(window.location.search).get('url') ?? '';
      window.history.replaceState(null, '', '/');
      fireAndForget('open deep link', run(raw));
    }
    let unlistenNative: (() => void) | undefined;
    if (detectShellKind() === 'native') {
      // Native scheme (row 50): Rust queues cold-start links and
      // emits warm ones; drain the queue, then listen live.
      void (async () => {
        const [{ listen }, { invoke }] = await Promise.all([
          import('@tauri-apps/api/event'),
          import('@tauri-apps/api/core'),
        ]);
        unlistenNative = await listen<string>('dockflow:deep-link', (event) => {
          fireAndForget('open deep link', run(event.payload));
        });
        const pending = await invoke<string[]>('take_pending_deep_links');
        for (const raw of pending) void run(raw);
      })();
    }
    return () => {
      window.removeEventListener('dockflow:deep-link', onEvent);
      unlistenNative?.();
    };
  }, []);

  return null;
}

async function executeDeepLink(
  path: string,
  input: Record<string, unknown>,
  trpc: Record<string, unknown>,
): Promise<void> {
  if (path === 'ui.openPanel') {
    const panelId = typeof input.panelId === 'string' ? input.panelId : '';
    if (!panelId) throw new Error('ui.openPanel needs panelId');
    openPanel(panelId as never);
    if (typeof input.tab === 'string') requestSettingsTab(input.tab);
    return;
  }
  if (path === 'ui.openSettingsTab') {
    const tab = typeof input.tab === 'string' ? input.tab : '';
    if (!tab) throw new Error('ui.openSettingsTab needs tab');
    openPanel('settings' as never);
    requestSettingsTab(tab);
    return;
  }
  // tRPC procedure by path: traverse the typed client proxy; the leaf's
  // own zod schema validates input server-side exactly like UI/MCP calls.
  let node: unknown = trpc;
  for (const segment of path.split('.')) {
    if (!node || typeof node !== 'object') throw new Error(`Unknown action "${path}"`);
    node = (node as Record<string, unknown>)[segment];
  }
  const leaf = node as {
    query?: (input: unknown) => Promise<unknown>;
    mutate?: (input: unknown) => Promise<unknown>;
  } | null;
  if (leaf?.mutate) await leaf.mutate(input);
  else if (leaf?.query) await leaf.query(input);
  else throw new Error(`Unknown action "${path}"`);
}
