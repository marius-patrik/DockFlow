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
import { type Conversation, conversationTitle } from './api';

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
  return (
    <>
      <Dialog open={renameTarget !== null} onOpenChange={(open) => !open && props.onRenameClose()}>
        <DialogContent>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              props.onRenameSubmit();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t('rename')} conversation</DialogTitle>
              <DialogDescription>Shown in the conversations sidebar.</DialogDescription>
            </DialogHeader>
            <Input
              value={renameValue}
              onChange={(event) => props.onRenameValueChange(event.target.value)}
              className="mt-3"
              autoFocus
              maxLength={200}
            />
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" onClick={props.onRenameClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={!renameValue.trim()}>
                {t('rename')}
              </Button>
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
            <AlertDialogTitle>Delete conversation?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleteTarget ? conversationTitle(deleteTarget, t('newChat')) : ''}” and its messages
              will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) props.onDeleteConfirm(deleteTarget);
              }}
            >
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
