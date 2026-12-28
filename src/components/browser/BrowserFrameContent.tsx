import type { Dispatch, RefObject, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserIcons } from '@/components/browser/icons';
import { NewTabPage } from '@/components/browser/NewTabPage';
import { PanelLoading } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import type { BrowserBookmark, BrowserHistoryEntry } from '@/lib/browser-client';
import { type BrowserTabState, browserFrameName } from '@/lib/browser-engine';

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
    sourceText,
    tabId,
    title,
    url,
  } = props;
  return (
    <>
      {engineError ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <BrowserIcons.clear className="size-5" />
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
          allow="autoplay; fullscreen"
          onLoad={() => setLoading(false)}
        />
      )}
    </>
  );
}
