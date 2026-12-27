import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserIcons } from '@/components/browser/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BrowserBookmark, BrowserHistoryEntry } from '@/lib/browser-client';
import type { BrowserTabState } from '@/lib/browser-engine';
import { displayUrl, hostnameOf, normalizeOmniboxInput } from '@/lib/browser-url';

/** New-tab page: search box, bookmarks, recent history, session restore. */

interface NewTabPageProps {
  isPrivate: boolean;
  searchEngine: string;
  bookmarks: BrowserBookmark[];
  history: BrowserHistoryEntry[];
  savedSession: BrowserTabState[];
  onNavigate: (url: string) => void;
  onRestoreSession: (tabs: BrowserTabState[]) => void;
}

export function NewTabPage(props: NewTabPageProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const Compass = BrowserIcons.compass;
  const EyeOff = BrowserIcons.privateTab;

  const submit = () => {
    const target = normalizeOmniboxInput(query, props.searchEngine);
    if (target) props.onNavigate(target);
  };

  const tile = (key: string, title: string, url: string) => (
    <button
      key={key}
      type="button"
      onClick={() => props.onNavigate(url)}
      className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-(--shell-background) px-3 py-2 text-left text-sm text-(--shell-foreground) hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)"
      title={url}
    >
      <img
        src={`https://${hostnameOf(url)}/favicon.ico`}
        alt=""
        className="size-4 shrink-0 rounded-[2px]"
        loading="lazy"
        onError={(event) => {
          (event.target as HTMLImageElement).style.visibility = 'hidden';
        }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title || displayUrl(url)}</span>
        <span className="block truncate text-[11px] opacity-60">{displayUrl(url)}</span>
      </span>
    </button>
  );

  return (
    <div className="flex h-full flex-col items-center overflow-y-auto bg-(--main-background) px-6 py-14">
      <div className="flex w-full max-w-2xl flex-col items-center gap-6">
        {props.isPrivate ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <EyeOff size={40} animateOnHover />
            <h1 className="text-xl font-semibold">{t('browser.privateTab')}</h1>
            <p className="max-w-md text-sm text-muted-foreground">
              {t('browser.privateDescription')}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <Compass size={40} animateOnHover />
            <h1 className="text-xl font-semibold">{t('browser.newTab')}</h1>
          </div>
        )}

        <form
          className="relative w-full"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <BrowserIcons.search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 opacity-50"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('browser.searchOrUrl')}
            className="h-11 rounded-full pl-10 text-base"
            autoFocus
          />
        </form>

        {!props.isPrivate && props.savedSession.length > 0 ? (
          <div className="flex w-full items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm">
            <BrowserIcons.history size={16} className="shrink-0 opacity-60" />
            <span className="min-w-0 flex-1 truncate">
              {t('browser.restoreSession', { count: props.savedSession.length })}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => props.onRestoreSession(props.savedSession)}
            >
              {t('browser.restore')}
            </Button>
          </div>
        ) : null}

        {!props.isPrivate && props.bookmarks.length > 0 ? (
          <section className="w-full">
            <h2 className="mb-2 text-xs font-medium text-muted-foreground">
              {t('browser.bookmarks')}
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {props.bookmarks
                .slice(0, 12)
                .map((bookmark) => tile(`b-${bookmark.id}`, bookmark.title, bookmark.url))}
            </div>
          </section>
        ) : null}

        {!props.isPrivate && props.history.length > 0 ? (
          <section className="w-full">
            <h2 className="mb-2 text-xs font-medium text-muted-foreground">
              {t('browser.recent')}
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {props.history
                .slice(0, 9)
                .map((entry) => tile(`h-${entry.id}`, entry.title, entry.url))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
