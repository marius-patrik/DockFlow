import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserClearDataDialog } from '@/components/browser/BrowserClearDataDialog';
import { BrowserClearHistoryDialog } from '@/components/browser/BrowserClearHistoryDialog';
import { BrowserFindBar } from '@/components/browser/BrowserFindBar';
import { BrowserFrameContent } from '@/components/browser/BrowserFrameContent';
import { BrowserSidebar, type BrowserSidebarTab } from '@/components/browser/BrowserSidebar';
import type { BrowserPanelProps } from '@/components/browser/browser-panel-props';
import { buildBrowserToolbarContributions } from '@/components/browser/build-browser-toolbar-contributions';
import { settingBool } from '@/components/browser/setting-bool';
import { settingString } from '@/components/browser/setting-string';
import { useBrowserAddress } from '@/components/browser/use-browser-address';
import { useBrowserKeybindings } from '@/components/browser/use-browser-keybindings';
import { useBrowserPageEvents } from '@/components/browser/use-browser-page-events';
import { ZOOM_STEPS } from '@/components/browser/zoom-steps';
import { isUnauthorized, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import {
  detectDockflowExtension,
  dispatchOpenPdf,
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
  isPdfUrl,
  normalizeOmniboxInput,
  unproxiedUrl,
} from '@/lib/browser-url';
import { parseSiteZoom } from '@/lib/browser-zoom/parse-site-zoom';
import { recordSiteZoom } from '@/lib/browser-zoom/record-site-zoom';
import { resolveSiteZoom } from '@/lib/browser-zoom/resolve-site-zoom';
import { listActiveBindings, useKeybindingsVersion } from '@/lib/keybindings';
import { useOmnibarContribution } from '@/lib/omnibar';
import { endpointCredentials, endpointUrl } from '@/lib/remote-servers/active-endpoint';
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
        const response = await fetch(endpointUrl('/api/browser/fetch'), {
          method: 'POST',
          credentials: endpointCredentials(),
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
    if (!target) return;
    setStackIndex(stackIndex - 1);
    navigate(target, { fromStack: true });
  }, [stack, stackIndex, navigate]);

  const goForward = useCallback(() => {
    if (stackIndex >= stack.length - 1) return;
    const target = stack[stackIndex + 1];
    if (!target) return;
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
          await fetch(endpointUrl('/api/browser/assets/eruda.js'), {
            credentials: endpointCredentials(),
          })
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

  // Per-site zoom: remembered per origin (never in private tabs), applied
  // on navigation, forgotten when the site returns to the default.
  const siteZoomRef = useRef<Record<string, number>>(
    isPrivate ? {} : parseSiteZoom(localStorage.getItem('dockflow-browser-site-zoom')),
  );
  const applyZoom = useCallback(
    (factor: number, remember = true) => {
      setZoom(factor);
      void sendBrowserCommand(iframeRef.current, 'zoom', { factor });
      if (remember && !isPrivate) {
        siteZoomRef.current = recordSiteZoom(
          siteZoomRef.current,
          urlRef.current,
          factor,
          zoomDefault,
        );
        localStorage.setItem('dockflow-browser-site-zoom', JSON.stringify(siteZoomRef.current));
      }
    },
    [isPrivate, zoomDefault],
  );
  const zoomOriginRef = useRef<string | null>(null);
  useEffect(() => {
    const origin = url === 'about:newtab' ? null : url;
    if (origin === zoomOriginRef.current) return;
    zoomOriginRef.current = origin;
    applyZoom(resolveSiteZoom(siteZoomRef.current, url, zoomDefault), false);
  }, [url, zoomDefault, applyZoom]);

  const zoomStep = useCallback(
    (direction: 1 | -1) => {
      const index = ZOOM_STEPS.findIndex((step) => step >= zoom - 0.001);
      const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, index + direction))];
      applyZoom(next ?? zoom);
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
  useEffect(() => {
    void [frameNonce, engineReady]; // trigger only: frameNonce/engineReady remount the iframe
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

  useBrowserPageEvents({
    api,
    downloadUrl,
    frameNonce,
    iframeRef,
    invalidate,
    isPrivate,
    keychainAutofill,
    navigate,
    panelApi: props.api,
    pdfHandoff,
    recordTab,
    setExtensionPresent,
    setLoading,
    setTitle,
    setUrl,
    t,
    tabId,
    zoom,
  });

  // Keep the proxied document's forwarded-keybinding set current when
  // commands register/unregister or the user rebinds a shortcut.
  const keybindingsVersion = useKeybindingsVersion();
  useEffect(() => {
    void [keybindingsVersion, frameNonce]; // trigger only: version is the trigger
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

  useBrowserKeybindings({
    applyZoom,
    goBack,
    goForward,
    openNewTab,
    reload,
    setFindOpen,
    t,
    toggleBookmark,
    zoomStep,
  });

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => {
      localStorage.setItem('dockflow-browser-sidebar', open ? 'closed' : 'open');
      return !open;
    });
  }, []);

  useToolbarContributions(
    [panelId, browserPanelId(tabId)],
    buildBrowserToolbarContributions({
      adBlock,
      applyZoom,
      downloadUrl,
      extensionPresent,
      goBack,
      goForward,
      homepage,
      isBookmarked,
      isPrivate,
      loading,
      navigate,
      openNewTab,
      reload,
      setClearOpen,
      setFindOpen,
      setSourceText,
      sidebarOpen,
      sourceText,
      stack,
      stackIndex,
      stop,
      t,
      toggleBookmark,
      toggleEruda,
      toggleSidebar,
      url,
      viewSource,
      zoom,
      zoomStep,
    }),
  );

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
          <BrowserFindBar
            findQuery={findQuery}
            findResult={findResult}
            iframeRef={iframeRef}
            runFind={runFind}
            setFindOpen={setFindOpen}
            setFindQuery={setFindQuery}
          />
        ) : null}

        <div className="relative min-h-0 flex-1">
          <BrowserFrameContent
            bookmarks={bookmarks}
            engineError={engineError}
            engineReady={engineReady}
            frameNonce={frameNonce}
            frameSrc={frameSrc}
            history={isPrivate ? [] : history}
            iframeRef={iframeRef}
            isPrivate={isPrivate}
            navigate={navigate}
            onRestoreSession={(tabs) => {
              for (const tab of tabs) {
                openBrowserTab({ id: tab.id, url: tab.url, title: tab.title });
              }
            }}
            savedSessionTabs={restoreSession && !isPrivate ? savedSessionTabs : []}
            setLoading={setLoading}
            sourceText={sourceText}
            tabId={tabId}
            title={title}
            url={url}
          />
        </div>
      </section>

      <BrowserClearDataDialog
        clearChoices={clearChoices}
        clearOpen={clearOpen}
        clearSiteData={clearSiteData}
        setClearChoices={setClearChoices}
        setClearOpen={setClearOpen}
      />

      <BrowserClearHistoryDialog
        clearHistory={() => {
          setClearHistoryConfirm(false);
          void api.history.clear.mutate().then(() => invalidate('history'));
        }}
        clearHistoryConfirm={clearHistoryConfirm}
        setClearHistoryConfirm={setClearHistoryConfirm}
      />
    </div>
  );
}

/** Per-page browser panel (id browser:<id>, params from Dockview). */
export function BrowserPagePanel(props: BrowserPanelProps) {
  return <BrowserPanel {...props} />;
}

export { newBrowserTabId };
