import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import {
  type ClipboardContextProvider,
  readClipboardText,
  writeClipboardText,
} from '@dockflow/lib/clipboard';
import { toast } from '@dockflow/lib/components/ui/toast';
import { handleBinding, listActiveBindings } from '@dockflow/lib/keybindings';
import { openBrowserTab } from '@dockflow/plugin-browser/functions/browser-engine';
import type { SitePermissions } from '@dockflow/plugin-browser/functions/browser-permissions/site-permission-keys';
import { faviconUrlFor, hostnameOf } from '@dockflow/plugin-browser/functions/browser-url';
import type { TFunction } from 'i18next';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { useEffect, useRef } from 'react';
import {
  dispatchOpenPdf,
  installCredentialsOverride,
  onBrowserPageEvent,
  sendBrowserCommand,
  syncBrowserKeybindings,
} from '../../functions/browser-bridge';
import { openBrowserTab } from '../../functions/browser-engine';
import type { SitePermissions } from '../../functions/browser-permissions/site-permission-keys';
import { faviconUrlFor, hostnameOf } from '../../functions/browser-url';
import type { BrowserApi } from '../browser-host/browser-host-types';
import type { BrowserPanelProps } from './browser-panel-props';

interface BrowserPageEventsOptions {
  api: BrowserApi;
  downloadUrl: (target: string, filename?: string) => Promise<void>;
  frameNonce: number;
  iframeRef: RefObject<HTMLIFrameElement | null>;
  invalidate: (key: string) => void;
  isPrivate: boolean;
  keychainAutofill: boolean;
  navigate: (target: string) => void;
  panelApi: BrowserPanelProps['api'];
  pdfHandoff: boolean;
  recordTab: (url: string, title: string) => void;
  setExtensionPresent: Dispatch<SetStateAction<boolean>>;
  setLoading: Dispatch<SetStateAction<boolean>>;
  setLoadError: Dispatch<SetStateAction<string | null>>;
  /** Effective per-site permissions for the current page. */
  permissions: SitePermissions;
  setTitle: Dispatch<SetStateAction<string>>;
  setUrl: Dispatch<SetStateAction<string>>;
  t: TFunction;
  tabId: string;
  zoom: number;
}

/**
 * Bridge events from the proxied document: navigation/history recording,
 * popups, downloads, context menu, keybindings and credential requests.
 * Page identity comes from the iframe location (see BrowserPanel), never
 * from page payloads.
 */
export function useBrowserPageEvents(options: BrowserPageEventsOptions) {
  const {
    api,
    downloadUrl,
    frameNonce,
    iframeRef,
    invalidate,
    isPrivate,
    keychainAutofill,
    navigate,
    panelApi,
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
  } = options;
  const lastRecordedRef = useRef('');
  // Bridge events from the proxied document. frameNonce re-registers the
  // listener against the remounted iframe after reload.
  useEffect(() => {
    void [frameNonce]; // trigger only: frameNonce re-registers against the remounted iframe
    return onBrowserPageEvent(iframeRef.current, (event) => {
      switch (event.event) {
        case 'navigate':
        case 'load':
        case 'ready': {
          if (!event.url || event.url === 'about:blank') return;
          // (Re)sync shell keybindings into the document so shortcuts
          // like Cmd+J work while the page is focused.
          void syncBrowserKeybindings(iframeRef.current, listActiveBindings());
          setLoadError(null);
          setUrl(event.url);
          if (event.title) setTitle(event.title);
          if (event.event === 'load') {
            setLoading(false);
            if (zoom !== 1) void sendBrowserCommand(iframeRef.current, 'zoom', { factor: zoom });
            if (keychainAutofill && permissions.autofill)
              void installCredentialsOverride(iframeRef.current);
          }
          panelApi?.setTitle(event.title || hostnameOf(event.url) || t('browser.title'));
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
              .catch((error) => reportCaughtError('record browser history visit', error));
          }
          break;
        }
        case 'popup':
          if (permissions.popups) openBrowserTab({ url: event.url, private: isPrivate });
          else toast.add({ title: t('browser.popupBlocked'), description: event.url });
          break;
        case 'pdf':
          if (pdfHandoff) dispatchOpenPdf(event.url);
          else navigate(event.url);
          break;
        case 'download':
          if (permissions.downloads) void downloadUrl(event.url, event.filename);
          else toast.add({ title: t('browser.downloadBlocked'), description: event.url });
          break;
        case 'error':
          setLoading(false);
          setLoadError(event.message || t('browser.loadFailed'));
          break;
        case 'extension':
          setExtensionPresent(event.present);
          break;
        case 'autofill-opportunity':
          if (!permissions.autofill) break;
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
              ).catch((error) => {
                ignoreCaughtError(
                  'cut browser page selection',
                  error,
                  'the reported selection text is used instead',
                );
                return null;
              });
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
                await sendBrowserCommand(iframe, 'clipboard-paste', { text }).catch((error) =>
                  reportCaughtError('paste into browser page', error),
                );
              }
            },
            selectAll: () => {
              void sendBrowserCommand(iframe, 'clipboard-select-all').catch((error) =>
                reportCaughtError('select all in browser page', error),
              );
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
          if (!permissions.autofill) break;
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
    panelApi,
    recordTab,
    t,
    tabId,
    zoom,
    frameNonce,
    setLoading,
    setLoadError,
    permissions,
    setUrl,
    setExtensionPresent,
    setTitle,
    iframeRef.current,
  ]);
}
