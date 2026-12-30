import { PanelLoading } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import { BrowserIcons } from '@dockflow/plugin-browser/components/browser/icons';
import { NewTabPage } from '@dockflow/plugin-browser/components/browser/NewTabPage';
import type {
  BrowserBookmark,
  BrowserHistoryEntry,
} from '@dockflow/plugin-browser/functions/browser-client';
import {
  type BrowserTabState,
  browserFrameName,
} from '@dockflow/plugin-browser/functions/browser-engine';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';

interface BrowserFrameContentProps {
  bookmarks: BrowserBookmark[];
  engineError: string | null;
  engineReady: boolean;
  frameNonce: number;
  frameSrc: string | undefined;
  history: BrowserHistoryEntry[];
  iframeRef: RefObject<HTMLIFrameElement | null>;
  isPrivate: boolean;
  navigate: (target: string) => void;
  onRestoreSession: (tabs: BrowserTabState[]) => void;
  savedSessionTabs: BrowserTabState[];
  setLoading: Dispatch<SetStateAction<boolean>>;
  /** Page load failure cause; renders the failure page with retry. */
  loadError: string | null;
  onRetry: () => void;
  /** Permissions-Policy allow value from per-site permissions. */
  frameAllow: string;
  sourceText: string | null;
  tabId: string;
  title: string;
  url: string;
}

/** Page surface: engine error, view-source, new-tab page, or the proxied iframe. */
export function BrowserFrameContent(props: BrowserFrameContentProps) {
  const { t } = useTranslation();
  const {
    bookmarks,
    engineError,
    engineReady,
    frameNonce,
    frameSrc,
    history,
    iframeRef,
    isPrivate,
    navigate,
    onRestoreSession,
    savedSessionTabs,
    setLoading,
    loadError,
    onRetry,
    frameAllow,
    sourceText,
    tabId,
    title,
    url,
  } = props;
  return (
    <>
      {engineError || loadError ? (
        <div
          role="alert"
          className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"
        >
          <BrowserIcons.clear className="size-5" />
          <p className="text-sm font-medium">{t('browser.loadFailed')}</p>
          <p className="max-w-md text-sm break-words whitespace-pre-wrap text-muted-foreground">
            {engineError ? `${t('browser.engineFailed')}: ${engineError}` : loadError}
          </p>
          {url !== 'about:newtab' ? (
            <p className="max-w-md truncate text-xs text-muted-foreground">{url}</p>
          ) : null}
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="sm" onClick={() => (engineError ? window.location.reload() : onRetry())}>
              {t('browser.retry')}
            </Button>
            {url !== 'about:newtab' ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
              >
                {t('browser.openExternally')}
              </Button>
            ) : null}
          </div>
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
          savedSession={savedSessionTabs}
          onNavigate={(target) => navigate(target)}
          onRestoreSession={onRestoreSession}
        />
      ) : !engineReady ? (
        <PanelLoading
          label={t('browser.startingEngine', { defaultValue: 'Starting browser engine…' })}
        />
      ) : (
        // No sandbox attribute: proxied documents are same-origin by
        // design (the SW scope and the panel bridge require it), so
        // allow-scripts + allow-same-origin would be an escapable
        // no-op that only draws Chrome's sandbox-escape warning.
        // `_top`/`_parent` targets are rewritten by scramjet to this
        // frame's name (browserFrameName) instead of escaping.
        <iframe
          ref={iframeRef}
          key={`${tabId}-${frameNonce}`}
          name={browserFrameName(tabId)}
          src={frameSrc}
          title={title || url}
          className="h-full w-full border-0 bg-white"
          allow={frameAllow}
          onLoad={() => setLoading(false)}
        />
      )}
    </>
  );
}
