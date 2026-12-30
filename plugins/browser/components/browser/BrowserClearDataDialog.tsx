import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Switch } from '@dockflow/lib/components/ui/switch';
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';

export interface BrowserClearChoices {
  history: boolean;
  cookies: boolean;
  cache: boolean;
  bookmarks: boolean;
  downloads: boolean;
  session: boolean;
}

interface BrowserClearDataDialogProps {
  clearChoices: BrowserClearChoices;
  clearOpen: boolean;
  clearSiteData: () => Promise<void>;
  setClearChoices: Dispatch<SetStateAction<BrowserClearChoices>>;
  setClearOpen: Dispatch<SetStateAction<boolean>>;
}

/** Clear browsing data dialog: per-category switches, destructive confirm. */
export function BrowserClearDataDialog(props: BrowserClearDataDialogProps) {
  const { t } = useTranslation();
  const { clearChoices, clearOpen, clearSiteData, setClearChoices, setClearOpen } = props;
  return (
    <Dialog open={clearOpen} onOpenChange={setClearOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('browser.clearData')}</DialogTitle>
          <DialogDescription>{t('browser.clearDataDescription')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 py-2">
          {(
            [
              ['history', t('browser.history')],
              ['cookies', t('browser.cookies')],
              ['cache', t('browser.cache')],
              ['bookmarks', t('browser.bookmarks')],
              ['downloads', t('browser.downloads')],
              ['session', t('browser.session')],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-3 text-sm">
              {label}
              <Switch
                checked={clearChoices[key]}
                onCheckedChange={(checked) =>
                  setClearChoices((previous) => ({ ...previous, [key]: checked }))
                }
              />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setClearOpen(false)}>
            {t('browser.cancel')}
          </Button>
          <Button variant="destructive" onClick={() => void clearSiteData()}>
            {t('browser.clearData')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
