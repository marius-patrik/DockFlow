import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatAbsoluteDateTime } from '@/lib/date-time/format-absolute-date-time';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { loadVersions } from '@/lib/version-history/version-history-store';
import type { VersionEntry } from '@/lib/version-history/version-history-types';

/**
 * The one version-history dialog (UX §12) for documents, diagrams
 * and profiles: newest first, each version restorable in one click.
 * Restoring writes through the surface's own save path, so the
 * restored state itself becomes the newest version.
 */
export function VersionHistoryDialog({
  open,
  onOpenChange,
  surface,
  id,
  onRestore,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  surface: string;
  id: string;
  onRestore: (entry: VersionEntry) => void;
}) {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<VersionEntry[]>([]);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setEntries(loadVersions(surface, id));
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('dataLoss.versionHistory')}</DialogTitle>
          <DialogDescription>{t('dataLoss.versionEmpty')}</DialogDescription>
        </DialogHeader>
        {entries.length === 0 ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('dataLoss.versionEmpty')}
          </p>
        ) : (
          <ul className="grid max-h-80 gap-2 overflow-y-auto">
            {entries.map((entry) => (
              <li
                key={entry.at}
                className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
              >
                <div className="grid min-w-0 gap-0.5">
                  <p className="truncate text-sm font-medium">{entry.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatAbsoluteDateTime(
                      entry.at,
                      getAccountLocale().locale,
                      getAccountLocale().timeZone,
                    )}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => {
                    onRestore(entry);
                    onOpenChange(false);
                  }}
                >
                  {t('dataLoss.versionRestore')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
