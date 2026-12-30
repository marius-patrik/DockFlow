import { Button } from '@dockflow/lib/components/ui/button';
import { personalityDay } from '@dockflow/lib/microcopy/personality-day';
import { personalityLineKey } from '@dockflow/lib/microcopy/personality-line-key';
import { focusOmnibar } from '@dockflow/lib/omnibar';
import { BrowserIcons } from '@dockflow/plugin-browser/components/browser/icons';
import type {
  BrowserBookmark,
  BrowserHistoryEntry,
} from '@dockflow/plugin-browser/functions/browser-client';
import type { BrowserTabState } from '@dockflow/plugin-browser/functions/browser-engine';
import { displayUrl, hostnameOf } from '@dockflow/plugin-browser/functions/browser-url';
import { useTranslation } from 'react-i18next';

/** New-tab page: omnibar focus prompt, bookmarks, recent history, session restore. */

interface NewTabPageProps {
  isPrivate: boolean;
  bookmarks: BrowserBookmark[];
  history: BrowserHistoryEntry[];
  savedSession: BrowserTabState[];
  onNavigate: (url: string) => void;
  onRestoreSession: (tabs: BrowserTabState[]) => void;
}

export function NewTabPage(props: NewTabPageProps) {
  const { t } = useTranslation();
  const Compass = BrowserIcons.compass;
  const EyeOff = BrowserIcons.privateTab;

  const tile = (key: string, title: string, url: string) => (
    <Button
      variant="outline"
      size="default"
      key={key}
      type="button"
      onClick={() => props.onNavigate(url)}
      className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-(--shell-background) px-3 py-2 text-start text-sm text-(--shell-foreground) hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)"
      aria-label={url}
    >
      <img
        src={`https://${hostnameOf(url)}/favicon.ico`}
        alt=""
        className="size-4 shrink-0 rounded-xs"
        loading="lazy"
        onError={(event) => {
          (event.target as HTMLImageElement).style.visibility = 'hidden';
        }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title || displayUrl(url)}</span>
        <span className="block truncate text-caption opacity-60">{displayUrl(url)}</span>
      </span>
    </Button>
  );

  return (
    <div className="flex h-full flex-col items-center overflow-y-auto bg-(--main-background) px-6 py-14">
      <div className="flex w-full max-w-2xl flex-col items-center gap-6">
        {props.isPrivate ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <EyeOff className="size-5" animateOnHover />
            <p className="max-w-md text-sm text-muted-foreground">
              {t('browser.privateDescription')}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-center">
            <Compass className="size-5" animateOnHover />
            <p className="max-w-md text-sm text-muted-foreground">
              {t(personalityLineKey('newTab', personalityDay()))}
            </p>
          </div>
        )}

        {/* No second address input (audit UX 9): the shell omnibar is
            the address bar; this just focuses it. */}
        <Button
          variant="outline"
          size="default"
          type="button"
          onClick={() => focusOmnibar()}
          className="flex h-11 w-full items-center gap-3 rounded-(--input-radius) border border-input bg-background px-4 text-start text-base text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          <BrowserIcons.search className="size-4 shrink-0 opacity-50" />
          <span className="min-w-0 flex-1 truncate">{t('browser.searchOrUrl')}</span>
        </Button>

        {!props.isPrivate && props.savedSession.length > 0 ? (
          <div className="flex w-full items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm">
            <BrowserIcons.history className="size-4 shrink-0 opacity-60" />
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
