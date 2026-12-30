import type { Dispatch, RefObject, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserIconButton, BrowserIcons } from '@dockflow/plugin-browser/components/browser/icons';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { sendBrowserCommand } from '@dockflow/plugin-browser/functions/browser-bridge';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';

interface BrowserFindBarProps {
  findQuery: string;
  findResult: { count: number; index: number } | null;
  iframeRef: RefObject<HTMLIFrameElement | null>;
  runFind: (query: string, direction?: 'next' | 'prev') => Promise<void>;
  setFindOpen: Dispatch<SetStateAction<boolean>>;
  setFindQuery: Dispatch<SetStateAction<string>>;
}

/** In-page find bar (content surface, not a panel toolbar). */
export function BrowserFindBar(props: BrowserFindBarProps) {
  const { t } = useTranslation();
  const { findQuery, findResult, iframeRef, runFind, setFindOpen, setFindQuery } = props;
  return (
    <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-2 py-1">
      <Input
        value={findQuery}
        onChange={(event) => {
          setFindQuery(event.target.value);
          fireAndForget('run browser find', runFind(event.target.value));
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') void runFind(findQuery, event.shiftKey ? 'prev' : 'next');
          if (event.key === 'Escape') {
            setFindOpen(false);
            fireAndForget(
              'clear browser find highlights',
              sendBrowserCommand(iframeRef.current, 'find-clear'),
            );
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
          fireAndForget(
            'clear browser find highlights',
            sendBrowserCommand(iframeRef.current, 'find-clear'),
          );
        }}
      />
    </div>
  );
}
