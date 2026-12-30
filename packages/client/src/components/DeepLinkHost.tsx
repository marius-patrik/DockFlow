import { detectShellKind } from '@dockflow/lib/detect-shell-kind';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { classifyDeepLink } from '@/lib/deep-links/classify-deep-link';
import { executeDeepLink } from '@/lib/deep-links/execute-deep-link';
import { parseDockflowLink } from '@/lib/deep-links/parse-dockflow-link';
import { enqueuePendingDeepLink, takePendingDeepLinks } from '@/lib/deep-links/pending-deep-links';
import { registerWebProtocolHandler } from '@/lib/deep-links/register-web-protocol-handler';
import { resolveDeepLinkConfirmation } from '@/lib/deep-links/resolve-deep-link-confirmation';
import { detectShellKind } from '@dockflow/lib/detect-shell-kind';
import { runCommandById } from '@/lib/keybindings';
import { openPanel, PANEL_IDS } from '@/lib/layout';
import { requestSettingsField } from '@/lib/palette/settings-field-request';
import { requestSettingsTab } from '@/lib/palette/settings-tab-request';
import { getActiveRemoteServer } from '@dockflow/lib/remote-servers/active-endpoint';
import { useSetting } from '@/lib/settings';
import { runActiveToolbarAction } from '@/lib/toolbar';
import { useTRPCClient } from '@/lib/trpc';
import { useSetting } from '@/lib/use-setting';

/**
 * Deep-link executor host (PLAN rows 23/50/81): `dockflow://action/…`
 * (dispatched as `dockflow:deep-link` by the native/web handler) and
 * `/link/…` on the current host resolve here. Read actions run
 * immediately; write actions confirm first when
 * `general.deepLinkWriteConfirmation` is on (default), showing the
 * decoded input; gated actions always confirm — that sheet is the
 * gate on this surface, since `_confirm` tokens are enforced only on
 * the MCP surface (see execute-deep-link.ts). The link is stripped
 * from the address bar so inputs never linger in history. On mount
 * the host also registers the `web+dockflow:` protocol handler where
 * the browser allows it, so scheme links open this client on the
 * current host; the handler lands here as `?deepLink=…` and unwraps
 * through the same flow.
 *
 * Auth first (plan custom-links.md): a server-action link opened
 * without a session is held pending (sessionStorage) and executed —
 * confirmation sheet included — only after sign-in, instead of
 * failing unauthenticated. Local `ui.*` intents need no session (the
 * shell is usable signed out) and run immediately, still confirming
 * write-class ones.
 */
export function DeepLinkHost() {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const { data: session, isPending: sessionPending } = useSession();
  const signedIn = Boolean(session);
  const confirmWrites = useSetting<boolean>('general.deepLinkWriteConfirmation') !== false;
  const stateRef = useRef({ confirmWrites, client, t, signedIn, sessionPending });
  stateRef.current = { confirmWrites, client, t, signedIn, sessionPending };

  const runRef = useRef<(raw: string) => Promise<void>>(async () => {});
  runRef.current = async (raw: string) => {
    const {
      confirmWrites: confirm,
      client: trpc,
      t: translate,
      signedIn: hasSession,
      sessionPending: sessionResolving,
    } = stateRef.current;
    let link: ReturnType<typeof parseDockflowLink>;
    try {
      // Current host: the active server when one is selected, else
      // the serving origin. HTTPS links naming any other host and
      // scheme links carrying a host refuse in the parser.
      link = parseDockflowLink(raw, getActiveRemoteServer()?.origin ?? window.location.origin);
    } catch (error) {
      toast.error(
        translate('deepLink.refused', {
          reason: error instanceof Error ? error.message : String(error),
        }),
      );
      return;
    }
    if (!hasSession && !link.path.startsWith('ui.')) {
      if (enqueuePendingDeepLink(raw)) {
        // Still resolving the initial session check: the drain effect
        // runs it momentarily if signed in, so only announce the hold
        // when signed out is already known.
        if (!sessionResolving) {
          toast.success(translate('deepLink.pendingSignIn', { action: link.path }));
        }
      } else {
        toast.error(
          translate('deepLink.failed', {
            action: link.path,
            reason: translate('deepLink.signInRequired'),
          }),
        );
      }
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
      await executeDeepLink(link.path, link.input, {
        openPanel: (panelId) => {
          if (!(PANEL_IDS as readonly string[]).includes(panelId)) {
            throw new Error(`Unknown panel "${panelId}"`);
          }
          openPanel(panelId as never);
        },
        requestSettingsTab,
        requestSettingsField,
        runCommand: runCommandById,
        runToolbarAction: runActiveToolbarAction,
        trpc: trpc as unknown as Record<string, unknown>,
      });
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

  // Drain links held pending sign-in as soon as a session exists
  // (covers both sign-in in this tab and a link held during the
  // initial session check resolving signed-in).
  useEffect(() => {
    if (!signedIn) return;
    for (const raw of takePendingDeepLinks()) {
      fireAndForget('open deep link', runRef.current(raw));
    }
  }, [signedIn]);

  useEffect(() => {
    const run = (raw: string) => runRef.current(raw);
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
