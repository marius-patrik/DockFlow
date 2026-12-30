import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { isUnauthorized, PanelLoading, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { Progress } from '@dockflow/lib/components/ui/progress';
import { toast } from '@dockflow/lib/components/ui/toast';
import { listActiveBindings, useKeybindingsVersion } from '@dockflow/lib/keybindings';
import { useOmnibarContribution } from '@dockflow/lib/omnibar';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { endpointCredentials, endpointUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import { confirmDestructiveEnabled, useSetting } from '@dockflow/lib/settings';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { ZOOM_STEPS } from '@dockflow/lib/zoom-steps';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  detectDockflowExtension,
  dispatchOpenPdf,
  sendBrowserCommand,
  syncBrowserKeybindings,
} from '../functions/browser-bridge';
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
} from '../functions/browser-engine';
import { registerBrowserFrame } from '../functions/browser-frame-registry';
import { iframeAllow } from '../functions/browser-permissions/iframe-allow';
import { parseSitePermissions } from '../functions/browser-permissions/parse-site-permissions';
import { recordSitePermission } from '../functions/browser-permissions/record-site-permission';
import { resolveSitePermissions } from '../functions/browser-permissions/resolve-site-permissions';
import type {
  SitePermissionKey,
  SitePermissions,
} from '../functions/browser-permissions/site-permission-keys';
import { addReadingListEntry } from '../functions/browser-reading-list/add-reading-list-entry';
import { parseReadingList } from '../functions/browser-reading-list/parse-reading-list';
import type { ReadingListEntry } from '../functions/browser-reading-list/reading-list-entry';
import { updateReadingListEntry } from '../functions/browser-reading-list/update-reading-list-entry';
import { assignBrowserTabGroup } from '../functions/browser-tab-groups/assign-browser-tab-group';
import type {
  BrowserTabGroup,
  BrowserTabGroupsState,
} from '../functions/browser-tab-groups/browser-tab-group';
import { groupBrowserTabs } from '../functions/browser-tab-groups/group-browser-tabs';
import { parseBrowserTabGroups } from '../functions/browser-tab-groups/parse-browser-tab-groups';
import { removeBrowserTabGroup } from '../functions/browser-tab-groups/remove-browser-tab-group';
import { upsertBrowserTabGroup } from '../functions/browser-tab-groups/upsert-browser-tab-group';
import {
  displayUrl,
  faviconUrlFor,
  isPdfUrl,
  normalizeOmniboxInput,
  unproxiedUrl,
} from '@dockflow/plugin-browser/functions/browser-url';
import { parseSiteZoom } from '@dockflow/plugin-browser/functions/browser-zoom/parse-site-zoom';
import { recordSiteZoom } from '@dockflow/plugin-browser/functions/browser-zoom/record-site-zoom';
import { resolveSiteZoom } from '@dockflow/plugin-browser/functions/browser-zoom/resolve-site-zoom';
import { isDocumentPath } from '@dockflow/plugin-document/functions/document';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserBookmarksBar } from '@/components/browser/BrowserBookmarksBar';
import { BrowserClearDataDialog } from '@/components/browser/BrowserClearDataDialog';
import { BrowserClearHistoryDialog } from '@/components/browser/BrowserClearHistoryDialog';
import {
  BrowserDownloadShelf,
  type ShelfDownload,
} from '@/components/browser/BrowserDownloadShelf';
import { BrowserFindBar } from '@/components/browser/BrowserFindBar';
import { BrowserFrameContent } from '@/components/browser/BrowserFrameContent';
import { BrowserSidebar, type BrowserSidebarTab } from '@/components/browser/BrowserSidebar';
import { BrowserSitePermissionsDialog } from '@/components/browser/BrowserSitePermissionsDialog';
import { BrowserTabGroupsBar } from '@/components/browser/BrowserTabGroupsBar';
import type { BrowserPanelProps } from '@/components/browser/browser-panel-props';
import { buildBrowserToolbarContributions } from '@/components/browser/build-browser-toolbar-contributions';
import { BrowserIcons } from '@/components/browser/icons';
import { settingBool } from '@/components/browser/setting-bool';
import { settingString } from '@/components/browser/setting-string';
import { useBrowserAddress } from '@/components/browser/use-browser-address';
import { useBrowserKeybindings } from '@/components/browser/use-browser-keybindings';
import { useBrowserPageEvents } from '@/components/browser/use-browser-page-events';
import { isUnauthorized, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Progress } from '@/components/ui/progress';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { isDocumentPath } from '@/lib/document';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { listActiveBindings, useKeybindingsVersion } from '@/lib/keybindings';
import { openDocumentFile, openFileInEditor, openPanel } from '@/lib/layout';
import { useOmnibarContribution } from '@/lib/omnibar';
import { promptText } from '@/lib/prompt/prompt-text';
import { endpointCredentials, endpointUrl } from '@/lib/remote-servers/active-endpoint';
import { confirmDestructiveEnabled, useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
} from '../functions/browser-url';
import { parseSiteZoom } from '../functions/browser-zoom/parse-site-zoom';
import { recordSiteZoom } from '../functions/browser-zoom/record-site-zoom';
import { resolveSiteZoom } from '../functions/browser-zoom/resolve-site-zoom';
import { BrowserBookmarksBar } from './browser/BrowserBookmarksBar';
import { BrowserClearDataDialog } from './browser/BrowserClearDataDialog';
import { BrowserClearHistoryDialog } from './browser/BrowserClearHistoryDialog';
import { BrowserDownloadShelf, type ShelfDownload } from './browser/BrowserDownloadShelf';
import { BrowserFindBar } from './browser/BrowserFindBar';
import { BrowserFrameContent } from './browser/BrowserFrameContent';
import { BrowserSidebar, type BrowserSidebarTab } from './browser/BrowserSidebar';
import { BrowserSitePermissionsDialog } from './browser/BrowserSitePermissionsDialog';
import { BrowserTabGroupsBar } from './browser/BrowserTabGroupsBar';
import type { BrowserPanelProps } from './browser/browser-panel-props';
import { buildBrowserToolbarContributions } from './browser/build-browser-toolbar-contributions';
import { BrowserIcons } from './browser/icons';
import { settingBool } from './browser/setting-bool';
import { settingString } from './browser/setting-string';
import { useBrowserAddress } from './browser/use-browser-address';
import { useBrowserKeybindings } from './browser/use-browser-keybindings';
import { useBrowserPageEvents } from './browser/use-browser-page-events';
import { getBrowserHost } from './browser-host/get-browser-host';

/**
 * Browser panel: one Dockview tab per page (browser:<id>, singleton
 * 'browser' = new-tab). Pages run proxied through scramjet in an iframe
 * (service worker + server transport; see ../functions/browser-engine.ts).
 * The address bar is a shell omnibar contribution; nav buttons are
 * global-toolbar contributions. The panel itself is content-only.
 */

export function BrowserPanel(props: BrowserPanelProps) {
  const { t } = useTranslation();
  const host = getBrowserHost();
  const { data: session, isPending: sessionPending } = host.useSession();
  const api = host.useBrowserApi();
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
  const showBookmarksBar = settingBool(useSetting('browser.bookmarksBar'), true);
  const showDownloadShelf = settingBool(useSetting('browser.downloadShelf'), true);
  const showPrivateBanner = settingBool(useSetting('browser.privateBanner'), true);
  const showLoadProgress = settingBool(useSetting('browser.loadProgress'), true);
  const showTabGroups = settingBool(useSetting('browser.tabGroups'), true);
  const tabGroupDefaultColor = settingString(useSetting('browser.tabGroupDefaultColor'), 'blue');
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
    () => readScopedMirror('dockflow-browser-sidebar') === 'open',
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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [permissionOverrides, setPermissionOverrides] = useState<
    Record<string, Partial<SitePermissions>>
  >(() =>
    isPrivate ? {} : parseSitePermissions(readScopedMirror('dockflow-browser-site-permissions')),
  );
  const [shelfDownloads, setShelfDownloads] = useState<ShelfDownload[]>([]);
  const readingListKey = `dockflow-browser-reading-list:${session?.user?.id ?? 'local'}`;
  const [readingList, setReadingList] = useState<ReadingListEntry[]>(() =>
    parseReadingList(readScopedMirror(readingListKey)),
  );
  const tabGroupsKey = `dockflow-browser-tab-groups:${session?.user?.id ?? 'local'}`;
  const [tabGroups, setTabGroups] = useState<BrowserTabGroupsState>(() =>
    parseBrowserTabGroups(readScopedMirror(tabGroupsKey)),
  );
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const urlRef = useRef(url);
  urlRef.current = url;
  const sessionSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const erudaSourceRef = useRef<string | null>(null);

  const enabled = Boolean(session);
  const historyQuery = useQuery({
    queryKey: ['browser', 'history'],
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        api.history.list.query(cursor ? { cursor, limit: 200 } : { limit: 200 }),
      ),
    enabled,
  });
  const bookmarksQuery = useQuery({
    queryKey: ['browser', 'bookmarks'],
    queryFn: () => api.bookmarks.list.query(),
    enabled,
  });
  const downloadsQuery = useQuery({
    queryKey: ['browser', 'downloads'],
    queryFn: () =>
      fetchAllKeysetPages((cursor) => api.downloads.list.query(cursor ? { cursor } : undefined)),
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
  const permissions = resolveSitePermissions(permissionOverrides, url);
  const changePermission = useCallback(
    (key: SitePermissionKey, allowed: boolean) => {
      setPermissionOverrides((previous) => {
        const next = recordSitePermission(previous, url, key, allowed);
        if (!isPrivate) {
          writeScopedMirror('dockflow-browser-site-permissions', JSON.stringify(next));
        }
        return next;
      });
    },
    [isPrivate, url],
  );
  // Session resolves after first render: reload the account's list then.
  useEffect(() => {
    setReadingList(parseReadingList(readScopedMirror(readingListKey)));
  }, [readingListKey]);
  useEffect(() => {
    setTabGroups(parseBrowserTabGroups(readScopedMirror(tabGroupsKey)));
  }, [tabGroupsKey]);
  const persistTabGroups = useCallback(
    (next: BrowserTabGroupsState) => {
      setTabGroups(next);
      if (!isPrivate) writeScopedMirror(tabGroupsKey, JSON.stringify(next));
    },
    [isPrivate, tabGroupsKey],
  );
  const addCurrentTabToGroup = useCallback(async () => {
    if (isPrivate) {
      toast.add({ title: t('browser.tabGroupPrivate') });
      return;
    }
    const currentGroup = tabGroups.groups.find(
      (group) => group.id === tabGroups.assignments[tabId],
    );
    const name = await promptText({
      title: t('browser.tabGroupNamePrompt'),
      initialValue: currentGroup?.name ?? '',
      confirmLabel: t('browser.tabGroupAdd'),
    });
    if (name === null || !name.trim()) return;
    try {
      const next = upsertBrowserTabGroup(tabGroups, {
        name,
        tabId,
        color: tabGroupDefaultColor,
      });
      persistTabGroups(next);
      toast.add({ title: t('browser.tabGroupJoined', { name: name.trim() }) });
    } catch (error) {
      toast.add({
        title: t('browser.tabGroupAdd'),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }, [isPrivate, persistTabGroups, t, tabGroupDefaultColor, tabGroups, tabId]);
  const openTabGroup = useCallback(
    (group: BrowserTabGroup) => {
      const { grouped } = groupBrowserTabs(tabGroups, [
        { id: tabId, url, title },
        ...loadLocalBrowserSession(),
      ]);
      const entry = grouped.find((item) => item.group.id === group.id);
      for (const tab of entry?.tabs ?? []) {
        if (tab.id !== tabId) openBrowserTab({ id: tab.id, url: tab.url, title: tab.title });
      }
    },
    [tabGroups, tabId, title, url],
  );
  const persistReadingList = useCallback(
    (next: ReadingListEntry[]) => {
      setReadingList(next);
      writeScopedMirror(readingListKey, JSON.stringify(next));
    },
    [readingListKey],
  );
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
          .catch((error) => {
            reportCaughtError('save browser session', error);
            return undefined;
          });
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
      const shelfId = `${Date.now()}-${target}`;
      setShelfDownloads((previous) => [
        {
          id: shelfId,
          filename: filename || target.split('/').pop() || target,
          status: 'downloading' as const,
        },
        ...previous,
      ]);
      try {
        const result = await api.downloads.create.mutate({
          url: target,
          filename,
          adBlock,
          allowLocalNetwork,
        });
        invalidate('downloads');
        setShelfDownloads((previous) =>
          previous.map((entry) =>
            entry.id === shelfId
              ? {
                  ...entry,
                  status: 'complete' as const,
                  filename: result.filename,
                  path: result.path,
                  sizeBytes: result.sizeBytes,
                }
              : entry,
          ),
        );
        toast.add({
          title: t('browser.downloadComplete'),
          description: result.path,
        });
      } catch (error) {
        setShelfDownloads((previous) =>
          previous.map((entry) =>
            entry.id === shelfId
              ? {
                  ...entry,
                  status: 'failed' as const,
                  error: error instanceof Error ? error.message : undefined,
                }
              : entry,
          ),
        );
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
        fireAndForget('view browser source', viewSource(normalized.slice('view-source:'.length)));
        return;
      }
      if (isPdfUrl(normalized) && pdfHandoff) {
        dispatchOpenPdf(normalized);
        return;
      }
      setSourceText(null);
      setLoadError(null);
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
    setLoadError(null);
    setLoading(true);
    setFrameNonce((nonce) => nonce + 1);
  }, [url]);

  const stop = useCallback(() => {
    fireAndForget('send browser command', sendBrowserCommand(iframeRef.current, 'stop'));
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

  const bookmarkToFolder = useCallback(async () => {
    if (url === 'about:newtab') return;
    const existing = bookmarks.find((bookmark) => bookmark.url === url);
    const folder = await promptText({
      title: t('browser.bookmarkFolderPrompt'),
      initialValue: existing?.folder ?? '',
      confirmLabel: t('browser.bookmark'),
    });
    if (folder === null) return;
    try {
      if (existing) await api.bookmarks.update.mutate({ id: existing.id, folder: folder.trim() });
      else {
        await api.bookmarks.add.mutate({
          url,
          title: title || displayUrl(url),
          faviconUrl: faviconUrlFor(url),
          folder: folder.trim(),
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

  const addToReadingList = useCallback(() => {
    if (url === 'about:newtab') return;
    if (isPrivate) {
      toast.add({ title: t('browser.readingListPrivate') });
      return;
    }
    persistReadingList(
      addReadingListEntry(readingList, { url, title: title || displayUrl(url) }, Date.now()),
    );
    toast.add({ title: t('browser.readingListAdded') });
  }, [isPrivate, persistReadingList, readingList, t, title, url]);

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
    isPrivate ? {} : parseSiteZoom(readScopedMirror('dockflow-browser-site-zoom')),
  );
  const applyZoom = useCallback(
    (factor: number, remember = true) => {
      setZoom(factor);
      fireAndForget(
        'send browser command',
        sendBrowserCommand(iframeRef.current, 'zoom', { factor }),
      );
      if (remember && !isPrivate) {
        siteZoomRef.current = recordSiteZoom(
          siteZoomRef.current,
          urlRef.current,
          factor,
          zoomDefault,
        );
        writeScopedMirror('dockflow-browser-site-zoom', JSON.stringify(siteZoomRef.current));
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
    setLoadError,
    permissions,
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
    labels: {
      identity: {
        secure: t('browser.identity.secure'),
        insecure: t('browser.identity.insecure'),
        local: t('browser.identity.local'),
        internal: t('browser.identity.internal'),
        unknown: t('browser.identity.unknown'),
      },
      openUrl: t('browser.openUrl'),
      searchFor: t('browser.searchFor'),
      bookmarks: t('browser.bookmarks'),
      history: t('browser.history'),
      search: t('browser.search'),
    },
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
      writeScopedMirror('dockflow-browser-sidebar', open ? 'closed' : 'open');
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
      bookmarkToFolder,
      addToReadingList,
      addCurrentTabToGroup,
      showTabGroups,
      setPermissionsOpen,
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
            readingList={readingList}
            onToggleRead={(target, read) =>
              persistReadingList(updateReadingListEntry(readingList, target, read))
            }
            onRemoveReading={(target) =>
              persistReadingList(updateReadingListEntry(readingList, target, null))
            }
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
        {isPrivate && showPrivateBanner ? (
          <div
            role="status"
            className="flex shrink-0 items-center gap-2 border-b border-border bg-(--shell-accent) px-3 py-1.5 text-xs text-(--shell-accent-foreground)"
          >
            <BrowserIcons.privateTab className="size-4 shrink-0" />
            <span className="font-medium">{t('browser.privateTab')}</span>
            <span className="min-w-0 truncate opacity-80">{t('browser.privateDescription')}</span>
          </div>
        ) : null}
        {showTabGroups && !isPrivate ? (
          <BrowserTabGroupsBar
            groups={tabGroups.groups}
            counts={Object.fromEntries(
              tabGroups.groups.map((group) => [
                group.id,
                Object.values(tabGroups.assignments).filter((id) => id === group.id).length,
              ]),
            )}
            currentGroupId={tabGroups.assignments[tabId] ?? null}
            onOpenGroup={openTabGroup}
            onAddCurrentTab={() => void addCurrentTabToGroup()}
            onRemoveCurrentTab={() =>
              persistTabGroups(assignBrowserTabGroup(tabGroups, tabId, null))
            }
            onDeleteGroup={(group) => persistTabGroups(removeBrowserTabGroup(tabGroups, group.id))}
          />
        ) : null}
        {showBookmarksBar && !isPrivate ? (
          <BrowserBookmarksBar
            bookmarks={bookmarks}
            onNavigate={(target) => navigate(target)}
            onOpenInNewTab={(target) => openBrowserTab({ url: target, private: isPrivate })}
          />
        ) : null}
        {loading && showLoadProgress && url !== 'about:newtab' ? (
          <Progress
            aria-label={t('browser.loadingPage')}
            value={null}
            className="h-0.5 shrink-0 gap-0"
          />
        ) : null}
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
            loadError={loadError}
            onRetry={reload}
            frameAllow={iframeAllow(permissions)}
            sourceText={sourceText}
            tabId={tabId}
            title={title}
            url={url}
          />
        </div>
        {showDownloadShelf ? (
          <BrowserDownloadShelf
            downloads={shelfDownloads}
            onOpen={(download) => {
              if (!download.path) return;
              if (host.isDocumentPath(download.path)) host.openDocumentFile(download.path);
              else host.openFileInEditor(download.path);
            }}
            onReveal={(download) => {
              if (!download.path) return;
              host.setSelectedFile(download.path);
              host.openPanel('files');
            }}
            onDismiss={(id) =>
              setShelfDownloads((previous) => previous.filter((entry) => entry.id !== id))
            }
            onClear={() => setShelfDownloads([])}
          />
        ) : null}
      </section>

      <BrowserSitePermissionsDialog
        open={permissionsOpen}
        onOpenChange={setPermissionsOpen}
        url={url}
        isPrivate={isPrivate}
        permissions={permissions}
        onChange={changePermission}
        onReset={() => {
          setPermissionOverrides((previous) => {
            const next = { ...previous };
            delete next[new URL(url).origin];
            if (!isPrivate) {
              writeScopedMirror('dockflow-browser-site-permissions', JSON.stringify(next));
            }
            return next;
          });
        }}
      />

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
          fireAndForget(
            'clear browser history',
            api.history.clear.mutate().then(() => invalidate('history')),
          );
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
