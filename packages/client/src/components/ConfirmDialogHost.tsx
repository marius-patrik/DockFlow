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
import { Input } from '@/components/ui/input';
import type { PendingConfirm } from '@/lib/confirm/confirm-state';
import { resolveConfirm } from '@/lib/confirm/resolve-confirm';
import { subscribeConfirm } from '@/lib/confirm/subscribe-confirm';
import { typedConfirmationMatches } from '@/lib/confirm/typed-confirmation-matches';

/**
 * Single host for `requestConfirm` (packages/client/src/lib/confirm): renders the queued
 * request as a themed AlertDialog. Dismissal (Escape/backdrop/cancel)
 * resolves false; only the action button resolves true.
 */
export function ConfirmDialogHost() {
  const { t } = useTranslation();
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [typed, setTyped] = useState('');
  const [typedFor, setTypedFor] = useState<number | null>(null);
  if (pending && typedFor !== pending.id) {
    setTypedFor(pending.id);
    setTyped('');
  }
  const armed = typedConfirmationMatches(pending?.requireTypedText, typed);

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
        {pending?.requireTypedText ? (
          <label htmlFor="confirm-typed-text" className="flex flex-col gap-2 text-sm">
            {t('confirmDialog.typeToConfirm', { phrase: pending.requireTypedText })}
            <Input
              id="confirm-typed-text"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              aria-label={t('confirmDialog.typeToConfirm', {
                phrase: pending.requireTypedText,
              })}
            />
          </label>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>{pending?.cancelLabel ?? t('confirmDialog.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            variant={pending?.destructive ? 'destructive' : 'default'}
            disabled={!armed}
            onClick={() => pending && armed && resolveConfirm(pending.id, true)}
          >
            {pending?.actionLabel ?? t('confirmDialog.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
