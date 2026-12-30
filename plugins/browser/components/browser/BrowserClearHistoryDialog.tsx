import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@dockflow/lib/components/ui/alert-dialog';
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';

interface BrowserClearHistoryDialogProps {
  clearHistory: () => void;
  clearHistoryConfirm: boolean;
  setClearHistoryConfirm: Dispatch<SetStateAction<boolean>>;
}

/** Confirmation before clearing all browsing history. */
export function BrowserClearHistoryDialog(props: BrowserClearHistoryDialogProps) {
  const { t } = useTranslation();
  const { clearHistory, clearHistoryConfirm, setClearHistoryConfirm } = props;
  return (
    <AlertDialog open={clearHistoryConfirm} onOpenChange={setClearHistoryConfirm}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('browser.clearHistory')}?</AlertDialogTitle>
          <AlertDialogDescription>{t('browser.clearHistoryDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('browser.keepHistory')}</AlertDialogCancel>
          <AlertDialogAction onClick={clearHistory}>{t('browser.clearHistory')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
