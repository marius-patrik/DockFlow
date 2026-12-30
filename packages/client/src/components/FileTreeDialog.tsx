/**
 * Create/rename/delete/move dialog for the file tree. Split from FileTree.tsx.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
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
import type { DialogState } from './FileTreeShared';

export function FileTreeDialog({
  dialog,
  dialogValue,
  setDialog,
  setDialogValue,
  submitDialog,
  pending,
}: {
  dialog: DialogState;
  dialogValue: string;
  setDialog: (dialog: DialogState) => void;
  setDialogValue: (value: string) => void;
  submitDialog: () => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [submitted, setSubmitted] = useState(false);
  // A fresh dialog starts clean; errors belong to the last attempt.
  const [prevDialog, setPrevDialog] = useState(dialog);
  if (prevDialog !== dialog) {
    setPrevDialog(dialog);
    setSubmitted(false);
  }
  const needsName = dialog !== null && dialog.kind !== 'delete' && dialog.kind !== 'move';
  const formErrors =
    submitted && needsName
      ? validateRequiredText(
          [{ fieldId: 'file-dialog-name', label: 'Name', value: dialogValue }],
          t('formFieldRequired'),
        )
      : [];
  const nameError = formErrors[0]?.message;
  const handleSubmit = () => {
    if (needsName) {
      setSubmitted(true);
      const errors = validateRequiredText(
        [{ fieldId: 'file-dialog-name', label: 'Name', value: dialogValue }],
        t('formFieldRequired'),
      );
      const first = firstFormErrorFieldId(errors);
      if (first) {
        focusFormField(first);
        return;
      }
    }
    submitDialog();
  };
  return (
    <Dialog open={dialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {dialog?.kind === 'create-file'
              ? 'New file'
              : dialog?.kind === 'create-folder'
                ? 'New folder'
                : dialog?.kind === 'rename'
                  ? 'Rename'
                  : dialog?.kind === 'move'
                    ? 'Move'
                    : dialog?.kind === 'tags'
                      ? 'Edit tags'
                      : 'Delete'}
          </DialogTitle>
          <DialogDescription>
            {dialog?.kind === 'delete'
              ? `Delete ${dialog.entry.path}${dialog.entry.type === 'directory' ? ' and everything inside it' : ''}? This cannot be undone.`
              : dialog?.kind === 'move'
                ? `Move ${dialog.from} to ${dialog.to}?`
                : dialog?.kind === 'rename'
                  ? `Rename ${dialog.entry.path}`
                  : dialog?.kind === 'tags'
                    ? `Comma-separated tags for ${dialog.entry.path}; empty clears them.`
                    : `Created in ${dialog && 'parentPath' in dialog ? dialog.parentPath || 'project root' : 'project root'}`}
          </DialogDescription>
        </DialogHeader>
        {dialog && dialog.kind !== 'delete' && dialog.kind !== 'move' ? (
          <div className="grid gap-1.5">
            <FormErrorSummary errors={formErrors} />
            <Label htmlFor="file-dialog-name">
              Name
              <RequiredMark />
            </Label>
            <Input
              id="file-dialog-name"
              aria-required
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? 'file-dialog-name-error' : undefined}
              value={dialogValue}
              onChange={(event) => setDialogValue(event.target.value)}
              onFocus={(event) => {
                // Select the stem so typing replaces the suggestion
                // but keeps its extension.
                const dot = dialogValue.lastIndexOf('.');
                event.target.setSelectionRange(0, dot > 0 ? dot : dialogValue.length);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSubmit();
              }}
              autoFocus
            />
            {nameError ? (
              <p id="file-dialog-name-error" className="text-xs text-destructive">
                {nameError}
              </p>
            ) : null}
            {dialog.kind === 'create-file' || dialog.kind === 'create-folder' ? (
              <p className="text-xs text-muted-foreground">{t('smartDefaultHint')}</p>
            ) : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" onClick={() => setDialog(null)}>
            Cancel
          </Button>
          <Button
            variant={dialog?.kind === 'delete' ? 'destructive' : 'default'}
            onClick={handleSubmit}
            disabled={pending}
          >
            {dialog?.kind === 'delete'
              ? 'Delete'
              : dialog?.kind === 'move'
                ? 'Move'
                : dialog?.kind === 'rename'
                  ? 'Rename'
                  : 'Create'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
