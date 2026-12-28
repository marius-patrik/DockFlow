import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { PendingConfirm } from '@/lib/confirm/confirm-state';
import { resolveConfirm } from '@/lib/confirm/resolve-confirm';
import { subscribeConfirm } from '@/lib/confirm/subscribe-confirm';

/**
 * Single host for `requestConfirm` (src/lib/confirm): renders the queued
 * request as a themed AlertDialog. Dismissal (Escape/backdrop/cancel)
 * resolves false; only the action button resolves true.
 */
export function ConfirmDialogHost() {
  const { t } = useTranslation();
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  useEffect(() => subscribeConfirm(setPending), []);

  return (
    <AlertDialog
      open={pending !== null}
      onOpenChange={(open) => {
        if (!open && pending) resolveConfirm(pending.id, false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{pending?.title}</AlertDialogTitle>
          {pending?.description ? (
            <AlertDialogDescription>{pending.description}</AlertDialogDescription>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{pending?.cancelLabel ?? t('confirmDialog.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            variant={pending?.destructive ? 'destructive' : 'default'}
            onClick={() => pending && resolveConfirm(pending.id, true)}
          >
            {pending?.actionLabel ?? t('confirmDialog.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
