import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { currentPrompt } from '@/lib/prompt/current-prompt';
import { resolvePrompt } from '@/lib/prompt/resolve-prompt';
import { subscribePrompts } from '@/lib/prompt/subscribe-prompts';

/**
 * Renders the head of the shared prompt queue (see `promptText`).
 * Enter confirms, Escape/backdrop/close cancel — fail-closed, the
 * caller's promise resolves `null` unless confirm is pressed.
 */
export function PromptDialogHost() {
  const { t } = useTranslation();
  const request = useSyncExternalStore(subscribePrompts, currentPrompt, currentPrompt);
  const [value, setValue] = useState('');

  useEffect(() => {
    if (request) setValue(request.initialValue);
  }, [request]);

  if (!request) return null;

  const confirm = () => resolvePrompt(request.id, value);
  const cancel = () => resolvePrompt(request.id, null);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) cancel();
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{request.title}</DialogTitle>
          {request.description ? (
            <DialogDescription>{request.description}</DialogDescription>
          ) : null}
        </DialogHeader>
        <Input
          autoFocus
          value={value}
          aria-label={request.title}
          placeholder={request.placeholder}
          inputMode={request.inputMode}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              confirm();
            }
          }}
          onFocus={(event) => event.target.select()}
        />
        <DialogFooter>
          <Button variant="outline" onClick={cancel}>
            {request.cancelLabel ?? t('promptDialog.cancel')}
          </Button>
          <Button onClick={confirm}>{request.confirmLabel ?? t('promptDialog.confirm')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
