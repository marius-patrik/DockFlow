/**
 * Create/rename/delete/move dialog for the file tree. Split from FileTree.tsx.
 */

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
import { Label } from '@/components/ui/label';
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
                    : 'Delete'}
          </DialogTitle>
          <DialogDescription>
            {dialog?.kind === 'delete'
              ? `Delete ${dialog.entry.path}${dialog.entry.type === 'directory' ? ' and everything inside it' : ''}? This cannot be undone.`
              : dialog?.kind === 'move'
                ? `Move ${dialog.from} to ${dialog.to}?`
                : dialog?.kind === 'rename'
                  ? `Rename ${dialog.entry.path}`
                  : `Created in ${dialog && 'parentPath' in dialog ? dialog.parentPath || 'project root' : 'project root'}`}
          </DialogDescription>
        </DialogHeader>
        {dialog && dialog.kind !== 'delete' && dialog.kind !== 'move' ? (
          <div className="grid gap-1.5">
            <Label htmlFor="file-dialog-name">Name</Label>
            <Input
              id="file-dialog-name"
              value={dialogValue}
              onChange={(event) => setDialogValue(event.target.value)}
              onFocus={(event) => {
                // Select the stem so typing replaces the suggestion
                // but keeps its extension.
                const dot = dialogValue.lastIndexOf('.');
                event.target.setSelectionRange(0, dot > 0 ? dot : dialogValue.length);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitDialog();
              }}
              autoFocus
            />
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
            onClick={submitDialog}
            disabled={
              pending ||
              (dialog?.kind !== 'delete' && dialog?.kind !== 'move' && !dialogValue.trim())
            }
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
