import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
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
import { Label } from '@/components/ui/label';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import type { Conversation } from './api';
import { conversationTitle } from './conversation-title';

export interface ConversationDialogsProps {
  renameTarget: Conversation | null;
  renameValue: string;
  onRenameValueChange: (value: string) => void;
  onRenameClose: () => void;
  onRenameSubmit: () => void;
  deleteTarget: Conversation | null;
  onDeleteClose: () => void;
  onDeleteConfirm: (conversation: Conversation) => void;
}

/** Rename + delete-confirmation dialogs for a conversation. */
export function ConversationDialogs(props: ConversationDialogsProps) {
  const { t } = useTranslation();
  const { renameTarget, renameValue, deleteTarget } = props;
  const [submitted, setSubmitted] = useState(false);
  // Every exit (cancel, dismiss, successful rename) resets the form.
  const closeRename = () => {
    setSubmitted(false);
    props.onRenameClose();
  };
  const formErrors = submitted
    ? validateRequiredText(
        [{ fieldId: 'conversation-rename-name', label: 'Conversation name', value: renameValue }],
        t('formFieldRequired'),
      )
    : [];
  const nameError = formErrors[0]?.message;
  return (
    <>
      <Dialog open={renameTarget !== null} onOpenChange={(open) => !open && closeRename()}>
        <DialogContent>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(true);
              const errors = validateRequiredText(
                [
                  {
                    fieldId: 'conversation-rename-name',
                    label: 'Conversation name',
                    value: renameValue,
                  },
                ],
                t('formFieldRequired'),
              );
              const first = firstFormErrorFieldId(errors);
              if (first) {
                focusFormField(first);
                return;
              }
              setSubmitted(false);
              props.onRenameSubmit();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t('rename')} conversation</DialogTitle>
              <DialogDescription>Shown in the conversations sidebar.</DialogDescription>
            </DialogHeader>
            <div className="mt-3 grid gap-2">
              <FormErrorSummary errors={formErrors} />
              <div className="grid gap-1">
                <Label htmlFor="conversation-rename-name">
                  Conversation name
                  <RequiredMark />
                </Label>
                <Input
                  id="conversation-rename-name"
                  aria-required
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? 'conversation-rename-name-error' : undefined}
                  value={renameValue}
                  onChange={(event) => props.onRenameValueChange(event.target.value)}
                  autoFocus
                  maxLength={200}
                />
                {nameError ? (
                  <p id="conversation-rename-name-error" className="text-xs text-destructive">
                    {nameError}
                  </p>
                ) : null}
              </div>
            </div>
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" onClick={closeRename}>
                Cancel
              </Button>
              <Button type="submit">{t('rename')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && props.onDeleteClose()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('panelUx.deleteConversationTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('panelUx.deleteConversationBody', {
                title: deleteTarget ? conversationTitle(deleteTarget, t('newAgent')) : '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('panelUx.keepConversation')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) props.onDeleteConfirm(deleteTarget);
              }}
            >
              {t('panelUx.deleteConversation')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
