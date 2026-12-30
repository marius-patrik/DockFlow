import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { BrowserIcons } from '@dockflow/plugin-browser/components/browser/icons';
import { groupBookmarksByFolder } from '@dockflow/plugin-browser/functions/browser-bookmarks/group-bookmarks-by-folder';
import type { BrowserBookmark } from '@dockflow/plugin-browser/functions/browser-client';
import { displayUrl } from '@dockflow/plugin-browser/functions/browser-url';
import { useTranslation } from 'react-i18next';

interface BrowserBookmarksBarProps {
  bookmarks: BrowserBookmark[];
  onNavigate: (url: string) => void;
  onOpenInNewTab: (url: string) => void;
}

/**
 * Bookmarks bar: unfiled bookmarks first, then one labelled group per
 * folder. Content strip (like the find bar), toggleable in Preferences
 * (`browser.bookmarksBar`); renders nothing without bookmarks.
 */
export function BrowserBookmarksBar(props: BrowserBookmarksBarProps) {
  const { t } = useTranslation();
  if (props.bookmarks.length === 0) return null;
  const groups = groupBookmarksByFolder(props.bookmarks);
  return (
    <nav
      aria-label={t('browser.bookmarksBar')}
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2 py-1"
    >
      {groups.map((group) => (
        <span key={group.folder || 'unfiled'} className="flex shrink-0 items-center gap-1">
          {group.folder ? (
            <span className="flex items-center gap-1 px-1 text-caption font-medium opacity-60">
              <BrowserIcons.bookmark className="size-3.5" />
              {group.folder}
            </span>
          ) : null}
          {group.bookmarks.map((bookmark) => (
            <Tip key={bookmark.id} content={displayUrl(bookmark.url)}>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                className="h-6 max-w-44 shrink-0 px-1.5 text-xs"
                onClick={() => props.onNavigate(bookmark.url)}
                onAuxClick={(event) => {
                  if (event.button === 1) props.onOpenInNewTab(bookmark.url);
                }}
              >
                <BrowserIcons.bookmarked className="size-3.5 shrink-0" />
                <span className="truncate">{bookmark.title || displayUrl(bookmark.url)}</span>
              </Button>
            </Tip>
          ))}
        </span>
      ))}
    </nav>
  );
}
