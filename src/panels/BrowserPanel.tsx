import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserSidebar, type BrowserSidebarTab } from '@/components/browser/BrowserSidebar';
import { BrowserIconButton, BrowserIcons, toolbarIcon } from '@/components/browser/icons';
import { NewTabPage } from '@/components/browser/NewTabPage';
import { useBrowserAddress } from '@/components/browser/use-browser-address';
import { isUnauthorized, PanelLoading, SignInRequired } from '@/components/PanelStates';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import {
  detectDockflowExtension,
  dispatchOpenPdf,
  installCredentialsOverride,
  onBrowserPageEvent,
  sendBrowserCommand,
  syncBrowserKeybindings,
} from '@/lib/browser-bridge';
import {
  type BrowserTabState,
  browserPanelId,
  clearBrowserSiteData,
  ensureBrowserEngine,
  forgetLocalBrowserTab,
  frameUrlFor,
  loadLocalBrowserSession,
  newBrowserTabId,
  openBrowserTab,
  recordLocalBrowserTab,
} from '@/lib/browser-engine';
import { registerBrowserFrame } from '@/lib/browser-frame-registry';
import {
  displayUrl,
  faviconUrlFor,
  hostnameOf,
  isPdfUrl,
  normalizeOmniboxInput,
  unproxiedUrl,
} from '@/lib/browser-url';
import {
  type ClipboardContextProvider,
  readClipboardText,
  writeClipboardText,
} from '@/lib/clipboard';
import {
  handleBinding,
  listActiveBindings,
  useKeybindingsVersion,
  useKeyCommand,
} from '@/lib/keybindings';
import { useOmnibarContribution } from '@/lib/omnibar';
import { confirmDestructiveEnabled, useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPCClient } from '@/lib/trpc';

/**
 * Browser panel: one Dockview tab per page (browser:<id>, singleton
 * 'browser' = new-tab). Pages run proxied through scramjet in an iframe
 * (service worker + server transport; see src/lib/browser-engine.ts).
 * The address bar is a shell omnibar contribution; nav buttons are
 * global-toolbar contributions. The panel itself is content-only.
 */

interface BrowserPanelProps {
  params?: { browserId?: string; url?: string; private?: boolean };
  api?: {
    id: string;
    setTitle: (title: string) => void;
    updateParameters?: (params: Record<string, unknown>) => void;
  };
}

const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

function settingString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value ? value : fallback;
}
function settingBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function BrowserPanel(props: BrowserPanelProps) {
  const { t } = useTranslation();
  const { data: session, isPending: sessionPending } = useSession();
  const client = useTRPCClient();
  const api = client.browser;
  const queryClient = useQueryClient();

  const panelId = props.api?.id ?? 'browser';
  const tabId =
    props.params?.browserId ??
    (panelId.startsWith('browser:') ? panelId.slice('browser:'.length) : 'main');
  const isPrivate = Boolean(props.params?.private);

  const searchEngine = settingString(useSetting('browser.searchEngine'), 'duckduckgo');
  const homepage = settingString(useSetting('browser.homepage'), 'about:newtab');
  const adBlock = settingBool(useSetting('browser.adBlock'), true);
  const allowLocalNetwork = settingBool(useSetting('browser.allowLocalNetwork'), false);
  const pdfHandoff = settingBool(useSetting('browser.pdfHandoff'), true);
  const restoreSession = settingBool(useSetting('browser.restoreSession'), true);
  const keychainAutofill = settingBool(useSetting('browser.keychainAutofill'), true);
  const defaultZoom = useSetting('browser.defaultZoom');
  const zoomDefault = typeof defaultZoom === 'number' && defaultZoom > 0 ? defaultZoom : 1;

  const [initial] = useState(() => {
    if (props.params?.url) return props.params.url;
    const saved = loadLocalBrowserSession().find((tab) => tab.id === tabId);
    return saved?.url ?? 'about:newtab';
  });
  const [url, setUrl] = useState(initial);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(initial !== 'about:newtab');
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [frameNonce, setFrameNonce] = useState(0);
  const [stack, setStack] = useState<string[]>(initial === 'about:newtab' ? [] : [initial]);
  const [stackIndex, setStackIndex] = useState(initial === 'about:newtab' ? -1 : 0);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => localStorage.getItem('dockflow-browser-sidebar') === 'open',
  );
  const [sidebarTab, setSidebarTab] = useState<BrowserSidebarTab>('history');
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findResult, setFindResult] = useState<{ count: number; index: number } | null>(null);
  const [zoom, setZoom] = useState(zoomDefault);
  const [sourceText, setSourceText] = useState<string | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearChoices, setClearChoices] = useState({
    history: true,
    cookies: true,
    cache: true,
    bookmarks: false,
    downloads: false,
    session: false,
  });
  const [clearHistoryConfirm, setClearHistoryConfirm] = useState(false);
  const [extensionPresent, setExtensionPresent] = useState(() => detectDockflowExtension().present);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const urlRef = useRef(url);
  urlRef.current = url;
  const lastRecordedRef = useRef('');
  const sessionSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const erudaSourceRef = useRef<string | null>(null);

  const enabled = Boolean(session);
  const historyQuery = useQuery({
    queryKey: ['browser', 'history'],
    queryFn: () => api.history.list.query({ limit: 200 }),
    enabled,
  });
  const bookmarksQuery = useQuery({
    queryKey: ['browser', 'bookmarks'],
    queryFn: () => api.bookmarks.list.query(),
    enabled,
  });
  const downloadsQuery = useQuery({
    queryKey: ['browser', 'downloads'],
    queryFn: () => api.downloads.list.query(),
    enabled,
  });
  const sessionQuery = useQuery({
    queryKey: ['browser', 'session'],
    queryFn: () => api.session.get.query(),
    enabled: enabled && restoreSession && !isPrivate,
  });

  const history = historyQuery.data ?? [];
  const bookmarks = bookmarksQuery.data ?? [];
  const downloads = downloadsQuery.data ?? [];
  const isBookmarked = bookmarks.some((bookmark) => bookmark.url === url);
  const savedSessionTabs: BrowserTabState[] = useMemo(() => {
    const local = loadLocalBrowserSession();
    const remote = (sessionQuery.data?.tabs ?? []).map((tab) => ({
      ...tab,
      updatedAt: 0,
    }));
    const merged = new Map<string, BrowserTabState>();
    for (const tab of [...remote, ...local]) {
      if (tab.id !== tabId) merged.set(tab.id, tab);
    }
    return [...merged.values()];
  }, [sessionQuery.data, tabId]);

  const invalidate = useCallback(
    (key: string) => void queryClient.invalidateQueries({ queryKey: ['browser', key] }),
    [queryClient],
  );

  // Engine bootstrap + config sync.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    ensureBrowserEngine({ adBlock, allowLocalNetwork, pdfHandoff })
      .then(() => {
        if (!cancelled) {
          setEngineReady(true);
          setEngineError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setEngineError(error instanceof Error ? error.message : String(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session, adBlock, allowLocalNetwork, pdfHandoff]);

  const persistSession = useCallback(
    (tabs: BrowserTabState[]) => {
      if (isPrivate || !restoreSession) return;
      if (sessionSaveTimer.current) clearTimeout(sessionSaveTimer.current);
      sessionSaveTimer.current = setTimeout(() => {
        void api.session.save
          .mutate({
            tabs: tabs.map(({ id, url: tabUrl, title: tabTitle }) => ({
              id,
              url: tabUrl,
              title: tabTitle,
              private: false,
            })),
            restoreOnLaunch: restoreSession,
          })
          .catch(() => undefined);
      }, 800);
    },
    [api, isPrivate, restoreSession],
  );

  const recordTab = useCallback(
    (tabUrl: string, tabTitle: string) => {
      if (isPrivate) return;
      const tabs = recordLocalBrowserTab({
        id: tabId,
        url: tabUrl,
        title: tabTitle,
        private: false,
        updatedAt: Date.now(),
      });
      persistSession(tabs);
      props.api?.updateParameters?.({ browserId: tabId, url: tabUrl, private: false });
    },
    [isPrivate, persistSession, props.api, tabId],
  );

  const downloadUrl = useCallback(
    async (target: string, filename?: string) => {
      try {
        const result = await api.downloads.create.mutate({
          url: target,
          filename,
          adBlock,
          allowLocalNetwork,
        });
        invalidate('downloads');
        toast.add({
          title: t('browser.downloadComplete'),
          description: result.path,
        });
      } catch (error) {
        toast.add({
          title: t('browser.downloadFailed'),
          description: error instanceof Error ? error.message : undefined,
        });
      }
    },
    [api, adBlock, allowLocalNetwork, invalidate, t],
  );

  const viewSource = useCallback(
    async (target?: string) => {
      const sourceUrl = target ?? url;
      if (!sourceUrl || sourceUrl === 'about:newtab') return;
      try {
        const response = await fetch('/api/browser/fetch', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'content-type': 'application/json',
            'x-dockflow-adblock': adBlock ? '1' : '0',
            'x-dockflow-allow-local': allowLocalNetwork ? '1' : '0',
          },
          body: JSON.stringify({ url: sourceUrl, method: 'GET', headers: [] }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        setSourceText(await response.text());
      } catch (error) {
        toast.add({
          title: t('browser.viewSourceFailed'),
          description: error instanceof Error ? error.message : undefined,
        });
      }
    },
    [url, adBlock, allowLocalNetwork, t],
  );

  const navigate = useCallback(
    (target: string, options: { replace?: boolean; fromStack?: boolean } = {}) => {
      const normalized = normalizeOmniboxInput(target, searchEngine) ?? target;
      if (normalized.startsWith('view-source:')) {
        void viewSource(normalized.slice('view-source:'.length));
        return;
      }
      if (isPdfUrl(normalized) && pdfHandoff) {
        dispatchOpenPdf(normalized);
        return;
      }
      setSourceText(null);
      setUrl(normalized);
      setTitle('');
      setLoading(normalized !== 'about:newtab');
      if (!options.fromStack) {
        setStack((previous) => {
          const base = options.replace
            ? previous.slice(0, stackIndex)
            : previous.slice(0, stackIndex + 1);
          const next = [...base, normalized];
          setStackIndex(next.length - 1);
          return next;
        });
      }
      if (normalized === 'about:newtab') {
        if (!isPrivate) {
          const tabs = forgetLocalBrowserTab(tabId);
          persistSession(tabs);
        }
      } else {
        recordTab(normalized, '');
      }
    },
    [searchEngine, pdfHandoff, stackIndex, isPrivate, tabId, persistSession, recordTab, viewSource],
  );

  const goBack = useCallback(() => {
    if (stackIndex <= 0) return;
    const target = stack[stackIndex - 1];
    setStackIndex(stackIndex - 1);
    navigate(target, { fromStack: true });
  }, [stack, stackIndex, navigate]);

  const goForward = useCallback(() => {
    if (stackIndex >= stack.length - 1) return;
    const target = stack[stackIndex + 1];
    setStackIndex(stackIndex + 1);
    navigate(target, { fromStack: true });
  }, [stack, stackIndex, navigate]);

  const reload = useCallback(() => {
    if (url === 'about:newtab') return;
    setLoading(true);
    setFrameNonce((nonce) => nonce + 1);
  }, [url]);

  const stop = useCallback(() => {
    void sendBrowserCommand(iframeRef.current, 'stop');
    setLoading(false);
  }, []);

  const toggleBookmark = useCallback(async () => {
    if (url === 'about:newtab') return;
    try {
      const existing = bookmarks.find((bookmark) => bookmark.url === url);
      if (existing) await api.bookmarks.remove.mutate({ id: existing.id });
      else {
        await api.bookmarks.add.mutate({
          url,
          title: title || displayUrl(url),
          faviconUrl: faviconUrlFor(url),
        });
      }
      invalidate('bookmarks');
    } catch (error) {
      toast.add({
        title: t('browser.bookmarkFailed'),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }, [api, bookmarks, invalidate, t, title, url]);

  const toggleEruda = useCallback(async () => {
    if (!erudaSourceRef.current) {
      try {
        erudaSourceRef.current = await (
          await fetch('/api/browser/assets/eruda.js', { credentials: 'same-origin' })
        ).text();
      } catch {
        toast.add({ title: t('browser.devtoolsFailed') });
        return;
      }
    }
    const result = await sendBrowserCommand<{ visible: boolean }>(
      iframeRef.current,
      'eruda-toggle',
      { source: erudaSourceRef.current },
      10000,
    );
    if (!result) toast.add({ title: t('browser.devtoolsFailed') });
  }, [t]);

  const applyZoom = useCallback((factor: number) => {
    setZoom(factor);
    void sendBrowserCommand(iframeRef.current, 'zoom', { factor });
  }, []);

  const zoomStep = useCallback(
    (direction: 1 | -1) => {
      const index = ZOOM_STEPS.findIndex((step) => step >= zoom - 0.001);
      const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, index + direction))];
      applyZoom(next);
    },
    [applyZoom, zoom],
  );

  const runFind = useCallback(async (query: string, direction?: 'next' | 'prev') => {
    const result = await sendBrowserCommand<{ count: number; index: number }>(
      iframeRef.current,
      'find',
      { query, direction },
    );
    setFindResult(result);
  }, []);

  const clearSiteData = useCallback(async () => {
    setClearOpen(false);
    try {
      await api.clearData.mutate({
        history: clearChoices.history,
        bookmarks: clearChoices.bookmarks,
        downloads: clearChoices.downloads,
        session: clearChoices.session,
      });
      await clearBrowserSiteData({
        cookies: clearChoices.cookies,
        cache: clearChoices.cache,
        serviceWorker: false,
      });
      if (clearChoices.session) {
        for (const tab of loadLocalBrowserSession()) forgetLocalBrowserTab(tab.id);
      }
      invalidate('history');
      invalidate('bookmarks');
      invalidate('downloads');
      invalidate('session');
      toast.add({ title: t('browser.clearDataDone') });
    } catch (error) {
      toast.add({
        title: t('browser.clearDataFailed'),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }, [api, clearChoices, invalidate, t]);

  // Register the iframe for bridge source binding. Page identity reads
  // the iframe's actual proxied location (decoded panel-side), falling
  // back to panel navigation state; page payloads never set identity.
  // biome-ignore lint/correctness/useExhaustiveDependencies: frameNonce/engineReady remount the iframe
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    return registerBrowserFrame(tabId, iframe, () => {
      try {
        const href = iframe.contentDocument?.location.href;
        if (href) return unproxiedUrl(href)?.url ?? urlRef.current;
      } catch {
        /* document gone; fall through */
      }
      return urlRef.current;
    });
  }, [tabId, frameNonce, engineReady]);

  // Bridge events from the proxied document. frameNonce re-registers the
  // listener against the remounted iframe after reload.
  // biome-ignore lint/correctness/useExhaustiveDependencies: frameNonce is intentional (see above)
  useEffect(() => {
    return onBrowserPageEvent(iframeRef.current, (event) => {
      switch (event.event) {
        case 'navigate':
        case 'load':
        case 'ready': {
          if (!event.url || event.url === 'about:blank') return;
          // (Re)sync shell keybindings into the document so shortcuts
          // like Cmd+J work while the page is focused.
          void syncBrowserKeybindings(iframeRef.current, listActiveBindings());
          setUrl(event.url);
          if (event.title) setTitle(event.title);
          if (event.event === 'load') {
            setLoading(false);
            if (zoom !== 1) void sendBrowserCommand(iframeRef.current, 'zoom', { factor: zoom });
            if (keychainAutofill) void installCredentialsOverride(iframeRef.current);
          }
          props.api?.setTitle(event.title || hostnameOf(event.url) || t('browser.title'));
          recordTab(event.url, event.title);
          const recordKey = `${event.url}\n${event.title}`;
          if (!isPrivate && lastRecordedRef.current !== recordKey) {
            lastRecordedRef.current = recordKey;
            void api.history.add
              .mutate({
                url: event.url,
                title: event.title,
                faviconUrl: faviconUrlFor(event.url),
              })
              .then(() => invalidate('history'))
              .catch(() => undefined);
          }
          break;
        }
        case 'popup':
          openBrowserTab({ url: event.url, private: isPrivate });
          break;
        case 'pdf':
          if (pdfHandoff) dispatchOpenPdf(event.url);
          else navigate(event.url);
          break;
        case 'download':
          void downloadUrl(event.url, event.filename);
          break;
        case 'error':
          setLoading(false);
          toast.add({ title: t('browser.loadFailed'), description: event.message });
          break;
        case 'extension':
          setExtensionPresent(event.present);
          break;
        case 'autofill-opportunity':
          window.dispatchEvent(
            new CustomEvent('dockflow:keychain-autofill-opportunity', {
              detail: { ...event, iframe: iframeRef.current, tabId },
            }),
          );
          break;
        case 'context-menu': {
          const iframe = iframeRef.current;
          const rect = iframe?.getBoundingClientRect();
          const provider: ClipboardContextProvider = {
            canCut: () => event.editable && !event.readOnly && Boolean(event.selection),
            canCopy: () => Boolean(event.selection),
            canPaste: () => event.editable && !event.readOnly,
            canSelectAll: () => true,
            copy: async () => {
              if (event.selection) {
                await writeClipboardText(event.selection, {
                  history: !event.sensitive,
                  source: 'Browser',
                });
              }
            },
            cut: async () => {
              const result = await sendBrowserCommand<{ text: string }>(
                iframe,
                'clipboard-cut',
              ).catch(() => null);
              const text = result?.text || event.selection;
              if (text) {
                await writeClipboardText(text, {
                  history: !event.sensitive,
                  source: 'Browser (cut)',
                });
              }
            },
            paste: async () => {
              const text = await readClipboardText();
              if (text !== null) {
                await sendBrowserCommand(iframe, 'clipboard-paste', { text }).catch(
                  () => undefined,
                );
              }
            },
            selectAll: () => {
              void sendBrowserCommand(iframe, 'clipboard-select-all').catch(() => undefined);
            },
            extraItems: [
              ...(event.linkUrl
                ? [
                    {
                      id: 'browser.copy-link',
                      label: 'Copy link address',
                      onSelect: () =>
                        void writeClipboardText(event.linkUrl, { source: 'Browser link' }),
                    },
                    {
                      id: 'browser.open-link-tab',
                      label: 'Open link in new tab',
                      onSelect: () => openBrowserTab({ url: event.linkUrl, private: isPrivate }),
                    },
                  ]
                : []),
              ...(event.imageUrl
                ? [
                    {
                      id: 'browser.copy-image-url',
                      label: 'Copy image address',
                      onSelect: () =>
                        void writeClipboardText(event.imageUrl, { source: 'Browser image' }),
                    },
                  ]
                : []),
              {
                id: 'browser.copy-page-url',
                label: 'Copy page URL',
                onSelect: () => void writeClipboardText(event.url, { source: 'Browser URL' }),
              },
            ],
          };
          window.dispatchEvent(
            new CustomEvent('dockflow:context-menu', {
              detail: {
                x: (rect?.left ?? 0) + event.x,
                y: (rect?.top ?? 0) + event.y,
                provider,
                targetInfo: event.linkUrl
                  ? {
                      type: 'link',
                      label: event.linkUrl,
                      panelId: 'browser',
                      payload: { href: event.linkUrl },
                      element: null,
                    }
                  : event.imageUrl
                    ? {
                        type: 'image',
                        label: 'Image',
                        panelId: 'browser',
                        payload: { src: event.imageUrl },
                        element: null,
                      }
                    : {
                        type: 'browser-page',
                        label: event.url,
                        panelId: 'browser',
                        payload: { url: event.url },
                        element: null,
                      },
              },
            }),
          );
          break;
        }
        case 'keybinding':
          // Shell shortcut pressed while the proxied page was focused;
          // the page already preventDefaulted it (synced bindings only).
          handleBinding(event.binding, event.typing);
          break;
        case 'credentials-request':
          window.dispatchEvent(
            new CustomEvent('dockflow:keychain-credentials-request', {
              detail: { ...event, iframe: iframeRef.current, tabId },
            }),
          );
          break;
      }
    });
  }, [
    api,
    downloadUrl,
    invalidate,
    isPrivate,
    keychainAutofill,
    navigate,
    pdfHandoff,
    props.api,
    recordTab,
    t,
    tabId,
    zoom,
    frameNonce,
  ]);

  // Keep the proxied document's forwarded-keybinding set current when
  // commands register/unregister or the user rebinds a shortcut.
  const keybindingsVersion = useKeybindingsVersion();
  // biome-ignore lint/correctness/useExhaustiveDependencies: version is the trigger
  useEffect(() => {
    void syncBrowserKeybindings(iframeRef.current, listActiveBindings());
  }, [keybindingsVersion, frameNonce]);

  // Address bar = shell omnibar contribution.
  const address = useBrowserAddress({
    url,
    searchEngine,
    history,
    bookmarks,
    onNavigate: (target) => navigate(target),
    placeholder: t('browser.searchOrUrl'),
    modeLabel: t('browser.title'),
    privateLabel: t('browser.privateTab'),
    isPrivate,
  });
  useOmnibarContribution([panelId, browserPanelId(tabId)], session ? address.contribution : null);

  const openNewTab = useCallback(
    (privateTab = false) => openBrowserTab({ url: 'about:newtab', private: privateTab }),
    [],
  );

  useKeyCommand({
    id: 'browser.new-tab',
    label: t('browser.newTab'),
    category: t('browser.title'),
    defaultBinding: 'mod+t',
    handler: () => openNewTab(false),
  });
  useKeyCommand({
    id: 'browser.new-private-tab',
    label: t('browser.privateTab'),
    category: t('browser.title'),
    defaultBinding: 'mod+shift+p',
    handler: () => openNewTab(true),
  });
  useKeyCommand({
    id: 'browser.reload',
    label: t('browser.reload'),
    category: t('browser.title'),
    defaultBinding: 'mod+r',
    handler: reload,
  });
  useKeyCommand({
    id: 'browser.back',
    label: t('browser.back'),
    category: t('browser.title'),
    defaultBinding: 'alt+arrowleft',
    handler: goBack,
  });
  useKeyCommand({
    id: 'browser.forward',
    label: t('browser.forward'),
    category: t('browser.title'),
    defaultBinding: 'alt+arrowright',
    handler: goForward,
  });
  useKeyCommand({
    id: 'browser.find',
    label: t('browser.find'),
    category: t('browser.title'),
    defaultBinding: 'mod+f',
    handler: () => setFindOpen(true),
  });
  useKeyCommand({
    id: 'browser.bookmark',
    label: t('browser.bookmark'),
    category: t('browser.title'),
    defaultBinding: 'mod+d',
    handler: () => void toggleBookmark(),
  });
  useKeyCommand({
    id: 'browser.zoom-in',
    label: t('browser.zoomIn'),
    category: t('browser.title'),
    defaultBinding: 'mod+=',
    handler: () => zoomStep(1),
  });
  useKeyCommand({
    id: 'browser.zoom-out',
    label: t('browser.zoomOut'),
    category: t('browser.title'),
    defaultBinding: 'mod+-',
    handler: () => zoomStep(-1),
  });
  useKeyCommand({
    id: 'browser.zoom-reset',
    label: t('browser.zoomReset'),
    category: t('browser.title'),
    defaultBinding: 'mod+0',
    handler: () => applyZoom(1),
  });

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => {
      localStorage.setItem('dockflow-browser-sidebar', open ? 'closed' : 'open');
      return !open;
    });
  }, []);

  useToolbarContributions([panelId, browserPanelId(tabId)], {
    menus: {
      panel: {
        label: t('browser.title'),
        items: [
          {
            id: 'browser.new-tab',
            label: t('browser.newTab'),
            icon: toolbarIcon(BrowserIcons.newTab),
            shortcut: 'mod+t',
            onSelect: () => openNewTab(false),
          },
          {
            id: 'browser.new-private-tab',
            label: t('browser.privateTab'),
            icon: toolbarIcon(BrowserIcons.privateTab),
            shortcut: 'mod+shift+p',
            onSelect: () => openNewTab(true),
          },
          {
            id: 'browser.bookmark',
            label: isBookmarked ? t('browser.removeBookmark') : t('browser.bookmark'),
            icon: toolbarIcon(isBookmarked ? BrowserIcons.bookmarked : BrowserIcons.bookmarkAdd),
            shortcut: 'mod+d',
            separatorBefore: true,
            disabled: url === 'about:newtab',
            onSelect: () => void toggleBookmark(),
          },
          {
            id: 'browser.download-page',
            label: t('browser.downloadPage'),
            icon: toolbarIcon(BrowserIcons.downloads),
            disabled: url === 'about:newtab',
            onSelect: () => void downloadUrl(url),
          },
          {
            id: 'browser.find',
            label: t('browser.find'),
            icon: toolbarIcon(BrowserIcons.find),
            shortcut: 'mod+f',
            onSelect: () => setFindOpen(true),
          },
          {
            id: 'browser.zoom',
            label: `${t('browser.zoom')} ${Math.round(zoom * 100)}%`,
            icon: toolbarIcon(BrowserIcons.zoom),
            submenu: [
              {
                id: 'browser.zoom-in',
                label: t('browser.zoomIn'),
                shortcut: 'mod+=',
                onSelect: () => zoomStep(1),
              },
              {
                id: 'browser.zoom-out',
                label: t('browser.zoomOut'),
                shortcut: 'mod+-',
                onSelect: () => zoomStep(-1),
              },
              {
                id: 'browser.zoom-reset',
                label: t('browser.zoomReset'),
                shortcut: 'mod+0',
                onSelect: () => applyZoom(1),
              },
            ],
          },
          {
            id: 'browser.view-source',
            label: t('browser.viewSource'),
            icon: toolbarIcon(BrowserIcons.viewSource),
            separatorBefore: true,
            disabled: url === 'about:newtab',
            onSelect: () => void viewSource(),
          },
          {
            id: 'browser.devtools',
            label: t('browser.devtools'),
            icon: toolbarIcon(BrowserIcons.devtools),
            disabled: url === 'about:newtab',
            onSelect: () => void toggleEruda(),
          },
          {
            id: 'browser.copy-url',
            label: t('browser.copyUrl'),
            icon: toolbarIcon(BrowserIcons.copy),
            disabled: url === 'about:newtab',
            onSelect: () => void writeClipboardText(url, { source: 'Browser URL' }),
          },
          {
            id: 'browser.clear-data',
            label: t('browser.clearData'),
            icon: toolbarIcon(BrowserIcons.clear),
            destructive: true,
            separatorBefore: true,
            onSelect: () => setClearOpen(true),
          },
        ],
      },
      view: [
        {
          id: 'browser.toggle-sidebar',
          label: sidebarOpen ? t('browser.hideSidebar') : t('browser.showSidebar'),
          icon: toolbarIcon(sidebarOpen ? BrowserIcons.sidebarClose : BrowserIcons.sidebarOpen),
          checked: sidebarOpen,
          onSelect: toggleSidebar,
        },
      ],
    },
    actions: [
      {
        id: 'browser.back',
        label: t('browser.back'),
        icon: toolbarIcon(BrowserIcons.back),
        disabled: stackIndex <= 0,
        onSelect: goBack,
      },
      {
        id: 'browser.forward',
        label: t('browser.forward'),
        icon: toolbarIcon(BrowserIcons.forward),
        disabled: stackIndex >= stack.length - 1,
        onSelect: goForward,
      },
      loading
        ? {
            id: 'browser.stop',
            label: t('browser.stop'),
            icon: toolbarIcon(BrowserIcons.stop),
            onSelect: stop,
          }
        : {
            id: 'browser.reload',
            label: t('browser.reload'),
            icon: toolbarIcon(BrowserIcons.reload),
            disabled: url === 'about:newtab',
            onSelect: reload,
          },
      {
        id: 'browser.home',
        label: t('browser.home'),
        icon: toolbarIcon(BrowserIcons.home),
        onSelect: () => navigate(homepage),
      },
      {
        id: 'browser.bookmark',
        label: isBookmarked ? t('browser.removeBookmark') : t('browser.bookmark'),
        icon: toolbarIcon(isBookmarked ? BrowserIcons.bookmarked : BrowserIcons.bookmarkAdd),
        checked: isBookmarked,
        disabled: url === 'about:newtab',
        onSelect: () => void toggleBookmark(),
      },
      {
        id: 'browser.new-tab',
        label: t('browser.newTab'),
        icon: toolbarIcon(BrowserIcons.newTab),
        onSelect: () => openNewTab(false),
      },
      {
        id: 'browser.toggle-sidebar',
        label: sidebarOpen ? t('browser.hideSidebar') : t('browser.showSidebar'),
        icon: toolbarIcon(sidebarOpen ? BrowserIcons.sidebarClose : BrowserIcons.sidebarOpen),
        checked: sidebarOpen,
        onSelect: toggleSidebar,
      },
      ...(sourceText !== null
        ? [
            {
              id: 'browser.close-source',
              label: t('browser.close'),
              icon: toolbarIcon(BrowserIcons.close),
              separatorBefore: true,
              onSelect: () => setSourceText(null),
            },
          ]
        : []),
    ],
    context: [
      {
        id: 'browser.new-tab',
        label: t('browser.newTab'),
        icon: toolbarIcon(BrowserIcons.newTab),
        onSelect: () => openNewTab(false),
      },
      {
        id: 'browser.new-private-tab',
        label: t('browser.privateTab'),
        icon: toolbarIcon(BrowserIcons.privateTab),
        onSelect: () => openNewTab(true),
      },
      {
        id: 'browser.reload',
        label: t('browser.reload'),
        icon: toolbarIcon(BrowserIcons.reload),
        disabled: url === 'about:newtab',
        onSelect: reload,
      },
      {
        id: 'browser.bookmark',
        label: isBookmarked ? t('browser.removeBookmark') : t('browser.bookmark'),
        icon: toolbarIcon(BrowserIcons.bookmark),
        disabled: url === 'about:newtab',
        onSelect: () => void toggleBookmark(),
      },
    ],
    status: [
      {
        id: 'browser.status',
        label: `${loading ? `${t('browser.loading', 'Loading')} · ` : ''}${
          isPrivate
            ? t('browser.privateTab')
            : url === 'about:newtab'
              ? t('browser.newTab')
              : `${displayUrl(url)}${adBlock ? ` · ${t('browser.adBlockOn')}` : ''}${extensionPresent ? ` · ${t('browser.extension')}` : ''}`
        }`,
        icon: toolbarIcon(isPrivate ? BrowserIcons.privateTab : BrowserIcons.shield),
      },
    ],
  });

  if (sessionPending)
    return <PanelLoading label={t('browser.loadingPanel', { defaultValue: 'Loading browser…' })} />;
  if (!session || isUnauthorized(historyQuery.error)) return <SignInRequired />;

  const frameSrc =
    url !== 'about:newtab' && engineReady
      ? `${frameUrlFor(url, isPrivate ? 'private' : 'normal')}${frameNonce ? `#dockflow-reload-${frameNonce}` : ''}`
      : undefined;

  return (
    <div className="flex h-full bg-(--main-background)">
      {sidebarOpen ? (
        <>
          <BrowserSidebar
            tab={sidebarTab}
            onTabChange={setSidebarTab}
            history={isPrivate ? [] : history}
            bookmarks={bookmarks}
            downloads={downloads}
            loading={historyQuery.isPending || bookmarksQuery.isPending}
            onNavigate={(target) => navigate(target)}
            onOpenInNewTab={(target) => openBrowserTab({ url: target, private: isPrivate })}
            onRemoveHistory={(id) =>
              void api.history.remove.mutate({ id }).then(() => invalidate('history'))
            }
            onRemoveBookmark={(id) =>
              void api.bookmarks.remove.mutate({ id }).then(() => invalidate('bookmarks'))
            }
            onRemoveDownload={(id) =>
              void api.downloads.remove.mutate({ id }).then(() => invalidate('downloads'))
            }
            onClearHistory={() => {
              if (confirmDestructiveEnabled()) setClearHistoryConfirm(true);
              else void api.history.clear.mutate().then(() => invalidate('history'));
            }}
            onClose={toggleSidebar}
          />
          <div className="w-px shrink-0 bg-border" />
        </>
      ) : null}

      <section className="flex min-w-0 flex-1 flex-col">
        {findOpen ? (
          <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-2 py-1">
            <Input
              value={findQuery}
              onChange={(event) => {
                setFindQuery(event.target.value);
                void runFind(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter')
                  void runFind(findQuery, event.shiftKey ? 'prev' : 'next');
                if (event.key === 'Escape') {
                  setFindOpen(false);
                  void sendBrowserCommand(iframeRef.current, 'find-clear');
                }
              }}
              placeholder={t('browser.findPlaceholder')}
              className="h-7 w-56 text-xs"
              autoFocus
            />
            <span className="text-xs text-muted-foreground">
              {findResult
                ? findResult.count > 0
                  ? `${findResult.index + 1}/${findResult.count}`
                  : t('browser.findNoResults')
                : ''}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => void runFind(findQuery, 'prev')}
            >
              {t('browser.findPrevious')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => void runFind(findQuery, 'next')}
            >
              {t('browser.findNext')}
            </Button>
            <BrowserIconButton
              icon={BrowserIcons.close}
              label={t('browser.close')}
              onClick={() => {
                setFindOpen(false);
                void sendBrowserCommand(iframeRef.current, 'find-clear');
              }}
            />
          </div>
        ) : null}

        <div className="relative min-h-0 flex-1">
          {engineError ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <BrowserIcons.clear size={32} />
              <p className="max-w-md text-sm break-words whitespace-pre-wrap text-muted-foreground">
                {t('browser.engineFailed')}: {engineError}
              </p>
              <Button size="sm" variant="outline" onClick={() => window.location.reload()}>
                {t('browser.reload')}
              </Button>
            </div>
          ) : sourceText !== null ? (
            <div className="flex h-full flex-col">
              <pre className="min-h-0 flex-1 overflow-auto p-3 font-mono text-xs whitespace-pre-wrap">
                {sourceText}
              </pre>
            </div>
          ) : url === 'about:newtab' ? (
            <NewTabPage
              isPrivate={isPrivate}
              bookmarks={bookmarks}
              history={isPrivate ? [] : history}
              savedSession={restoreSession && !isPrivate ? savedSessionTabs : []}
              onNavigate={(target) => navigate(target)}
              onRestoreSession={(tabs) => {
                for (const tab of tabs) {
                  openBrowserTab({ id: tab.id, url: tab.url, title: tab.title });
                }
              }}
            />
          ) : !engineReady ? (
            <PanelLoading
              label={t('browser.startingEngine', { defaultValue: 'Starting browser engine…' })}
            />
          ) : (
            <iframe
              ref={iframeRef}
              key={`${tabId}-${frameNonce}`}
              src={frameSrc}
              title={title || url}
              className="h-full w-full border-0 bg-white"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
              allow="autoplay; fullscreen"
              onLoad={() => setLoading(false)}
            />
          )}
        </div>
      </section>

      <Dialog open={clearOpen} onOpenChange={setClearOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('browser.clearData')}</DialogTitle>
            <DialogDescription>{t('browser.clearDataDescription')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 py-2">
            {(
              [
                ['history', t('browser.history')],
                ['cookies', t('browser.cookies')],
                ['cache', t('browser.cache')],
                ['bookmarks', t('browser.bookmarks')],
                ['downloads', t('browser.downloads')],
                ['session', t('browser.session')],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3 text-sm">
                {label}
                <Switch
                  checked={clearChoices[key]}
                  onCheckedChange={(checked) =>
                    setClearChoices((previous) => ({ ...previous, [key]: checked }))
                  }
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearOpen(false)}>
              {t('browser.cancel')}
            </Button>
            <Button variant="destructive" onClick={() => void clearSiteData()}>
              {t('browser.clearData')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={clearHistoryConfirm} onOpenChange={setClearHistoryConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('browser.clearHistory')}?</AlertDialogTitle>
            <AlertDialogDescription>{t('browser.clearHistoryDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('browser.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setClearHistoryConfirm(false);
                void api.history.clear.mutate().then(() => invalidate('history'));
              }}
            >
              {t('browser.clearHistory')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Per-page browser panel (id browser:<id>, params from Dockview). */
export function BrowserPagePanel(props: BrowserPanelProps) {
  return <BrowserPanel {...props} />;
}

export { newBrowserTabId };
