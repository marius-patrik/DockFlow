import { writeClipboardText } from '@dockflow/lib/clipboard';
import type { ToolbarContributions } from '@dockflow/lib/toolbar';
import { BrowserIcons, toolbarIcon } from '@dockflow/plugin-browser/components/browser/icons';
import { displayUrl, siteIdentity } from '@dockflow/plugin-browser/functions/browser-url';
import type { TFunction } from 'i18next';
import type { Dispatch, SetStateAction } from 'react';

interface BrowserToolbarOptions {
  adBlock: boolean;
  applyZoom: (factor: number) => void;
  downloadUrl: (target: string, filename?: string) => Promise<void>;
  extensionPresent: boolean;
  goBack: () => void;
  goForward: () => void;
  homepage: string;
  isBookmarked: boolean;
  isPrivate: boolean;
  loading: boolean;
  navigate: (target: string) => void;
  openNewTab: (privateTab?: boolean) => void;
  reload: () => void;
  setClearOpen: Dispatch<SetStateAction<boolean>>;
  setFindOpen: Dispatch<SetStateAction<boolean>>;
  setSourceText: Dispatch<SetStateAction<string | null>>;
  sidebarOpen: boolean;
  sourceText: string | null;
  stack: string[];
  stackIndex: number;
  stop: () => void;
  t: TFunction;
  toggleBookmark: () => Promise<void>;
  bookmarkToFolder: () => Promise<void>;
  addToReadingList: () => void;
  addCurrentTabToGroup: () => Promise<void>;
  showTabGroups: boolean;
  setPermissionsOpen: Dispatch<SetStateAction<boolean>>;
  toggleEruda: () => Promise<void>;
  toggleSidebar: () => void;
  url: string;
  viewSource: (target?: string) => Promise<void>;
  zoom: number;
  zoomStep: (direction: 1 | -1) => void;
}

/**
 * Browser tools for the global toolbar / menubar / context menu / status
 * bar (ADR-0026): the panel itself renders no toolbar.
 */
export function buildBrowserToolbarContributions(
  options: BrowserToolbarOptions,
): ToolbarContributions {
  const {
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
  } = options;
  return {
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
            id: 'browser.bookmark-folder',
            label: t('browser.bookmarkToFolder'),
            icon: toolbarIcon(BrowserIcons.bookmark),
            disabled: url === 'about:newtab',
            onSelect: () => void bookmarkToFolder(),
          },
          {
            id: 'browser.reading-list-add',
            label: t('browser.addToReadingList'),
            icon: toolbarIcon(BrowserIcons.pdf),
            disabled: url === 'about:newtab',
            onSelect: addToReadingList,
          },
          ...(showTabGroups && !isPrivate
            ? [
                {
                  id: 'browser.tab-group-add',
                  label: t('browser.tabGroupAdd'),
                  icon: toolbarIcon(BrowserIcons.bookmark),
                  onSelect: () => void addCurrentTabToGroup(),
                },
              ]
            : []),
          {
            id: 'browser.site-permissions',
            label: t('browser.sitePermissions'),
            icon: toolbarIcon(BrowserIcons.lock),
            disabled: url === 'about:newtab',
            onSelect: () => setPermissionsOpen(true),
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
            consequence: t('browser.clearDataDescription'),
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
              : `${displayUrl(url)} · ${t(`browser.identity.${siteIdentity(url).kind}`)}${adBlock ? ` · ${t('browser.adBlockOn')}` : ''}${extensionPresent ? ` · ${t('browser.extension')}` : ''}`
        }`,
        icon: toolbarIcon(isPrivate ? BrowserIcons.privateTab : BrowserIcons.shield),
      },
    ],
  };
}
