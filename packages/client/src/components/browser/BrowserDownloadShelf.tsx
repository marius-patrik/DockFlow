import { useTranslation } from 'react-i18next';
import { BrowserIconButton } from '@/components/browser/browser-icon-button';
import { BrowserIcons } from '@/components/browser/icons';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

export interface ShelfDownload {
  id: string;
  filename: string;
  status: 'downloading' | 'complete' | 'failed';
  path?: string | undefined;
  sizeBytes?: number | null | undefined;
  error?: string | undefined;
}

interface BrowserDownloadShelfProps {
  downloads: ShelfDownload[];
  onOpen: (download: ShelfDownload) => void;
  onReveal: (download: ShelfDownload) => void;
  onDismiss: (id: string) => void;
  onClear: () => void;
}

/**
 * Download shelf: this tab's downloads with live state, open and
 * reveal-in-Files actions. Toggleable in Preferences
 * (`browser.downloadShelf`); the full list stays in the sidebar.
 */
export function BrowserDownloadShelf(props: BrowserDownloadShelfProps) {
  const { t } = useTranslation();
  if (props.downloads.length === 0) return null;
  return (
    <section
      aria-label={t('browser.downloads')}
      className="flex shrink-0 items-stretch gap-2 overflow-x-auto border-t border-border px-2 py-1.5"
    >
      {props.downloads.map((download) => (
        <div
          key={download.id}
          className="flex min-w-52 shrink-0 flex-col gap-1 rounded-md border border-border px-2 py-1.5"
        >
          <div className="flex items-center gap-1.5 text-xs">
            <BrowserIcons.downloads className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-medium">{download.filename}</span>
            <BrowserIconButton
              icon={BrowserIcons.close}
              label={t('browser.remove')}
              onClick={() => props.onDismiss(download.id)}
              className="size-5"
            />
          </div>
          {download.status === 'downloading' ? (
            <>
              <Progress aria-label={t('browser.downloading')} value={null} className="h-1" />
              <span className="text-caption opacity-60">{t('browser.downloading')}</span>
            </>
          ) : download.status === 'failed' ? (
            <span className="truncate text-caption text-destructive">
              {download.error || t('browser.downloadFailed')}
            </span>
          ) : (
            <div className="flex items-center gap-1">
              <span className="flex-1 truncate text-caption opacity-60">
                {download.sizeBytes != null
                  ? `${Math.max(1, Math.round(download.sizeBytes / 1024))} KB`
                  : t('browser.downloadComplete')}
              </span>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                className="h-6 px-1.5 text-xs"
                onClick={() => props.onOpen(download)}
              >
                {t('browser.downloadOpen')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                className="h-6 px-1.5 text-xs"
                onClick={() => props.onReveal(download)}
              >
                {t('browser.downloadReveal')}
              </Button>
            </div>
          )}
        </div>
      ))}
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className="h-auto shrink-0 self-center px-1.5 text-xs"
        onClick={props.onClear}
      >
        {t('browser.downloadShelfClear')}
      </Button>
    </section>
  );
}
