import { useTranslation } from 'react-i18next';
import { ImportExportDialog } from '@/components/keychain/import-export';
import { PasswordGeneratorDialog } from '@/components/keychain/password-generator';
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
import type { DecryptedItem, VaultItemRecord } from '@/lib/keychain-types';
import type { ImportedItem } from '@/lib/keychain-vault';

export interface KeychainDialogsProps {
  generatorOpen: boolean;
  setGeneratorOpen: (open: boolean) => void;
  importExportOpen: boolean;
  setImportExportOpen: (open: boolean) => void;
  vaultKey: Uint8Array | null;
  items: DecryptedItem[];
  importItems: (imported: ImportedItem[]) => Promise<{ created: number; ids: string[] }>;
  undoImport: (ids: string[]) => Promise<void>;
  clipboardClearSeconds: number;
  deleteTarget: VaultItemRecord | null;
  setDeleteTarget: (record: VaultItemRecord | null) => void;
  deleteForever: (record: VaultItemRecord) => Promise<void>;
  changePasswordOpen: boolean;
  setChangePasswordOpen: (open: boolean) => void;
  newPassword: string;
  setNewPassword: (value: string) => void;
  newPasswordConfirm: string;
  setNewPasswordConfirm: (value: string) => void;
  busy: boolean;
  handleChangePassword: () => Promise<void>;
  rotatedRecoveryKey: string | null;
  setRotatedRecoveryKey: (key: string | null) => void;
}

export function KeychainDialogs(props: KeychainDialogsProps) {
  const { t } = useTranslation();
  const {
    generatorOpen,
    setGeneratorOpen,
    importExportOpen,
    setImportExportOpen,
    vaultKey,
    items,
    importItems,
    undoImport,
    clipboardClearSeconds,
    deleteTarget,
    setDeleteTarget,
    deleteForever,
    changePasswordOpen,
    setChangePasswordOpen,
    newPassword,
    setNewPassword,
    newPasswordConfirm,
    setNewPasswordConfirm,
    busy,
    handleChangePassword,
    rotatedRecoveryKey,
    setRotatedRecoveryKey,
  } = props;
  return (
    <>
      <PasswordGeneratorDialog
        open={generatorOpen}
        onOpenChange={setGeneratorOpen}
        clipboardClearSeconds={clipboardClearSeconds}
      />
      <ImportExportDialog
        open={importExportOpen}
        onOpenChange={setImportExportOpen}
        vaultKey={vaultKey}
        items={items}
        onImport={importItems}
        onUndoImport={undoImport}
      />
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('keychain.deleteForeverTitle', { defaultValue: 'Delete forever?' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('keychain.deleteForeverDescription', {
                defaultValue: '“{{title}}” will be permanently deleted. This cannot be undone.',
                title: deleteTarget?.title ?? '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t('keychain.cancel', { defaultValue: 'Cancel' })}
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && void deleteForever(deleteTarget)}>
              {t('keychain.deleteForever', { defaultValue: 'Delete forever' })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('keychain.changePassword', { defaultValue: 'Change vault password' })}
            </DialogTitle>
            <DialogDescription>
              {t('keychain.changePasswordDescription', {
                defaultValue:
                  'Items stay encrypted under the same vault key; only its wrapping changes. Your recovery key keeps working.',
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <Label className="text-xs">
                {t('keychain.newPassword', { defaultValue: 'New vault password' })}
              </Label>
              <Input
                aria-label={t('keychain.newPassword')}
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs">
                {t('keychain.create.confirm', { defaultValue: 'Confirm password' })}
              </Label>
              <Input
                aria-label={t('keychain.create.confirm')}
                type="password"
                autoComplete="new-password"
                value={newPasswordConfirm}
                onChange={(event) => setNewPasswordConfirm(event.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangePasswordOpen(false)}>
              {t('keychain.cancel', { defaultValue: 'Cancel' })}
            </Button>
            <Button
              disabled={busy || newPassword.length < 10 || newPassword !== newPasswordConfirm}
              onClick={() => void handleChangePassword()}
            >
              {t('keychain.changePasswordSubmit', { defaultValue: 'Change password' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={rotatedRecoveryKey !== null}
        onOpenChange={(open) => !open && setRotatedRecoveryKey(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('keychain.recovery.saveTitle', { defaultValue: 'Save your recovery key' })}
            </DialogTitle>
            <DialogDescription>
              {t('keychain.recovery.rotatedDescription', {
                defaultValue:
                  'Your old recovery key no longer works. This new key is shown once — store it somewhere safe, offline.',
              })}
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-center font-mono text-base tracking-wider break-all select-all">
            {rotatedRecoveryKey}
          </p>
          <DialogFooter>
            <Button onClick={() => setRotatedRecoveryKey(null)}>
              {t('keychain.close', { defaultValue: 'Close' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      );
    </>
  );
}
