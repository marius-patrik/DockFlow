import { PanelSidebar } from '@dockflow/lib/components/PanelSidebar';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { BrowserIconButton, BrowserIcons } from '@dockflow/plugin-browser/components/browser/icons';
import type {
  BrowserBookmark,
  BrowserDownload,
  BrowserHistoryEntry,
} from '@dockflow/plugin-browser/functions/browser-client';
import type { ReadingListEntry } from '@dockflow/plugin-browser/functions/browser-reading-list/reading-list-entry';
import { displayUrl, hostnameOf } from '@dockflow/plugin-browser/functions/browser-url';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * History/bookmarks/downloads sidebar, styled like the main sidebar and
 * the Agent panel's conversation sidebar (shell surface vars, h-7 rows).
 */

export type BrowserSidebarTab = 'history' | 'bookmarks' | 'downloads' | 'reading';

interface BrowserSidebarProps {
  tab: BrowserSidebarTab;
  onTabChange: (tab: BrowserSidebarTab) => void;
  history: BrowserHistoryEntry[];
  bookmarks: BrowserBookmark[];
  downloads: BrowserDownload[];
  readingList: ReadingListEntry[];
  onToggleRead: (url: string, read: boolean) => void;
  onRemoveReading: (url: string) => void;
  loading: boolean;
  onNavigate: (url: string) => void;
  onOpenInNewTab: (url: string) => void;
  onRemoveHistory: (id: number) => void;
  onRemoveBookmark: (id: number) => void;
  onRemoveDownload: (id: number) => void;
  /** Keyset pagination (§22): more history/bookmarks/downloads pages remain. */
  hasMoreHistory: boolean;
  onLoadMoreHistory: () => void;
  hasMoreBookmarks: boolean;
  onLoadMoreBookmarks: () => void;
  hasMoreDownloads: boolean;
  onLoadMoreDownloads: () => void;
  onClearHistory: () => void;
  onClose: () => void;
}

function Favicon({ url, faviconUrl }: { url: string; faviconUrl?: string | null | undefined }) {
  const [failed, setFailed] = useState(false);
  const src = faviconUrl ?? `https://${hostnameOf(url)}/favicon.ico`;
  if (failed || !hostnameOf(url).includes('.')) {
    const Icon = BrowserIcons.earth;
    return <Icon className="size-3.5 shrink-0 opacity-60" />;
  }
  return (
    <img
      src={src}
      alt=""
      className="size-3.5 shrink-0 rounded-xs"
      onError={() => setFailed(true)}
      loading="lazy"
    />
  );
}

export function BrowserSidebar(props: BrowserSidebarProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const matches = (title: string, url: string) =>
    !query || title.toLowerCase().includes(query) || url.toLowerCase().includes(query);

  const tabs: { id: BrowserSidebarTab; label: string; icon: typeof BrowserIcons.history }[] = [
    { id: 'history', label: t('browser.history'), icon: BrowserIcons.history },
    { id: 'bookmarks', label: t('browser.bookmarks'), icon: BrowserIcons.bookmark },
    { id: 'downloads', label: t('browser.downloads'), icon: BrowserIcons.downloads },
    { id: 'reading', label: t('browser.readingList'), icon: BrowserIcons.pdf },
  ];

  const row = (
    key: string,
    title: string,
    url: string,
    faviconUrl: string | null | undefined,
    onRemove: () => void,
    removeLabel: string,
    detail?: string,
  ) => (
    <div
      key={key}
      className="group flex h-7 w-full items-center gap-2 rounded-md px-2 text-sm hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)"
    >
      <Tip content={url}>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-start"
          onClick={() => props.onNavigate(url)}
          onAuxClick={(event) => {
            if (event.button === 1) props.onOpenInNewTab(url);
          }}
        >
          <Favicon url={url} faviconUrl={faviconUrl} />
          <span className="min-w-0 flex-1 truncate">{title || displayUrl(url)}</span>
          <span className="max-w-24 shrink-0 truncate text-caption text-(--shell-foreground)/50">
            {detail ?? hostnameOf(url)}
          </span>
        </Button>
      </Tip>
      <BrowserIconButton
        icon={BrowserIcons.close}
        label={removeLabel}
        onClick={onRemove}
        className="size-5 opacity-0 group-hover:opacity-100"
      />
    </div>
  );

  const loadMore = (onLoadMore: () => void) => (
    <Button
      variant="plain"
      size="none"
      type="button"
      className="flex h-7 w-full items-center justify-center rounded-md px-2 text-xs text-(--shell-foreground)/60 hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)"
      onClick={onLoadMore}
    >
      {t('browser.loadMore', { defaultValue: 'Load more' })}
    </Button>
  );

  return (
    <PanelSidebar
      id="browser"
      side="left"
      defaultWidth={256}
      className="flex flex-col bg-(--shell-background) text-(--shell-foreground)"
    >
      <div className="flex shrink-0 flex-col gap-1.5 p-2 pb-1">
        <div className="flex items-center gap-1">
          {tabs.map((entry) => (
            <BrowserIconButton
              key={entry.id}
              icon={entry.icon}
              label={entry.label}
              active={props.tab === entry.id}
              onClick={() => props.onTabChange(entry.id)}
            />
          ))}
          <span className="min-w-0 flex-1 truncate px-1 text-xs font-medium text-(--shell-foreground)/70">
            {tabs.find((entry) => entry.id === props.tab)?.label}
          </span>
          {props.tab === 'history' && props.history.length > 0 ? (
            <BrowserIconButton
              icon={BrowserIcons.clear}
              label={t('browser.clearHistory')}
              onClick={props.onClearHistory}
            />
          ) : null}
          <BrowserIconButton
            icon={BrowserIcons.sidebarClose}
            label={t('browser.hideSidebar')}
            onClick={props.onClose}
          />
        </div>
        <div className="relative">
          <BrowserIcons.search className="size-3.5 pointer-events-none absolute top-1/2 start-2 -translate-y-1/2 opacity-50" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('browser.searchSidebar')}
            className="h-7 ps-7 text-xs"
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {props.loading ? (
          <Skeleton className="m-1 h-24" />
        ) : props.tab === 'history' ? (
          props.history.filter((entry) => matches(entry.title, entry.url)).length > 0 ? (
            <>
              {props.history
                .filter((entry) => matches(entry.title, entry.url))
                .map((entry) =>
                  row(
                    `h-${entry.id}`,
                    entry.title,
                    entry.url,
                    entry.faviconUrl,
                    () => props.onRemoveHistory(entry.id),
                    t('browser.removeHistoryEntry'),
                  ),
                )}
              {props.hasMoreHistory ? loadMore(props.onLoadMoreHistory) : null}
            </>
          ) : (
            <p className="px-2.5 pt-2 text-xs text-(--shell-foreground)/50">
              {t('browser.noHistory')}
            </p>
          )
        ) : props.tab === 'bookmarks' ? (
          props.bookmarks.filter((entry) => matches(entry.title, entry.url)).length > 0 ? (
            <>
              {props.bookmarks
                .filter((entry) => matches(entry.title, entry.url))
                .map((entry) =>
                  row(
                    `b-${entry.id}`,
                    entry.title,
                    entry.url,
                    entry.faviconUrl,
                    () => props.onRemoveBookmark(entry.id),
                    t('browser.removeBookmark'),
                    entry.folder || undefined,
                  ),
                )}
              {props.hasMoreBookmarks ? loadMore(props.onLoadMoreBookmarks) : null}
            </>
          ) : (
            <p className="px-2.5 pt-2 text-xs text-(--shell-foreground)/50">
              {t('browser.noBookmarks')}
            </p>
          )
        ) : props.tab === 'reading' ? (
          props.readingList.filter((entry) => matches(entry.title, entry.url)).length > 0 ? (
            props.readingList
              .filter((entry) => matches(entry.title, entry.url))
              .map((entry) => (
                <div
                  key={`r-${entry.url}`}
                  className={`group flex h-7 w-full items-center gap-2 rounded-md px-2 text-sm hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${entry.read ? 'opacity-50' : ''}`}
                >
                  <Tip content={entry.url}>
                    <Button
                      variant="plain"
                      size="none"
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-2 text-start"
                      onClick={() => {
                        props.onToggleRead(entry.url, true);
                        props.onNavigate(entry.url);
                      }}
                      onAuxClick={(event) => {
                        if (event.button === 1) props.onOpenInNewTab(entry.url);
                      }}
                    >
                      <Favicon url={entry.url} />
                      <span className="min-w-0 flex-1 truncate">
                        {entry.title || displayUrl(entry.url)}
                      </span>
                      <span className="max-w-24 shrink-0 truncate text-caption text-(--shell-foreground)/50">
                        {entry.read ? t('browser.readingRead') : hostnameOf(entry.url)}
                      </span>
                    </Button>
                  </Tip>
                  <BrowserIconButton
                    icon={BrowserIcons.close}
                    label={t('browser.remove')}
                    onClick={() => props.onRemoveReading(entry.url)}
                    className="size-5 opacity-0 group-hover:opacity-100"
                  />
                </div>
              ))
          ) : (
            <p className="px-2.5 pt-2 text-xs text-(--shell-foreground)/50">
              {t('browser.noReadingList')}
            </p>
          )
        ) : props.downloads.length > 0 ? (
          <>
            {props.downloads
              .filter((entry) => matches(entry.filename, entry.url))
              .map((entry) =>
                row(
                  `d-${entry.id}`,
                  entry.filename,
                  entry.url,
                  null,
                  () => props.onRemoveDownload(entry.id),
                  t('browser.removeDownload'),
                  entry.sizeBytes != null
                    ? `${Math.max(1, Math.round(entry.sizeBytes / 1024))} KB`
                    : entry.status,
                ),
              )}
            {props.hasMoreDownloads ? loadMore(props.onLoadMoreDownloads) : null}
          </>
        ) : (
          <p className="px-2.5 pt-2 text-xs text-(--shell-foreground)/50">
            {t('browser.noDownloads')}
          </p>
        )}
      </div>
    </PanelSidebar>
  );
}
