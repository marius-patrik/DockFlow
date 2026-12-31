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
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import type {
  DecryptedItem,
  VaultItemRecord,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import type { ImportedItem } from '@dockflow/plugin-keychain/functions/keychain-vault';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  VAULT_PASSWORD_MIN_LENGTH,
  validateVaultPasswordChange,
} from '../functions/validate-vault-password-change';
import { ImportExportDialog } from './import-export';
import { PasswordGeneratorDialog } from './password-generator';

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
  const [changeAttempted, setChangeAttempted] = useState(false);
  const vaultErrors = validateVaultPasswordChange({
    newPassword,
    confirmPassword: newPasswordConfirm,
  });
  const vaultErrorText = (code: string | undefined): string | null => {
    switch (code) {
      case 'next-required':
        return t('keychain.recovery.passwordRequired', {
          defaultValue: 'Enter a new vault password.',
        });
      case 'next-too-short':
        return t('keychain.recovery.passwordTooShort', {
          count: VAULT_PASSWORD_MIN_LENGTH,
          defaultValue: 'Use at least {{count}} characters.',
        });
      case 'confirm-required':
        return t('keychain.recovery.passwordConfirmRequired', {
          defaultValue: 'Repeat the new vault password.',
        });
      case 'confirm-mismatch':
        return t('keychain.recovery.passwordMismatch', {
          defaultValue: 'Passwords do not match.',
        });
      default:
        return null;
    }
  };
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
              {t('keychain.keepItem', { defaultValue: 'Keep item' })}
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && void deleteForever(deleteTarget)}>
              {t('keychain.deleteForever', { defaultValue: 'Delete forever' })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog
        open={changePasswordOpen}
        onOpenChange={(open) => {
          if (!open) setChangeAttempted(false);
          setChangePasswordOpen(open);
        }}
      >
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
              <Label className="text-xs" htmlFor="vault-new-password">
                {t('keychain.newPassword', { defaultValue: 'New vault password' })}
              </Label>
              <Input
                id="vault-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                aria-invalid={changeAttempted && vaultErrors.next ? true : undefined}
                aria-describedby={
                  changeAttempted && vaultErrors.next ? 'vault-new-password-error' : undefined
                }
                onChange={(event) => setNewPassword(event.target.value)}
              />
              {changeAttempted && vaultErrorText(vaultErrors.next) ? (
                <p id="vault-new-password-error" className="text-xs text-destructive">
                  {vaultErrorText(vaultErrors.next)}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs" htmlFor="vault-confirm-password">
                {t('keychain.create.confirm', { defaultValue: 'Confirm password' })}
              </Label>
              <Input
                id="vault-confirm-password"
                type="password"
                autoComplete="new-password"
                value={newPasswordConfirm}
                aria-invalid={changeAttempted && vaultErrors.confirm ? true : undefined}
                aria-describedby={
                  changeAttempted && vaultErrors.confirm
                    ? 'vault-confirm-password-error'
                    : undefined
                }
                onChange={(event) => setNewPasswordConfirm(event.target.value)}
              />
              {changeAttempted && vaultErrorText(vaultErrors.confirm) ? (
                <p id="vault-confirm-password-error" className="text-xs text-destructive">
                  {vaultErrorText(vaultErrors.confirm)}
                </p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangePasswordOpen(false)}>
              {t('keychain.keepItem', { defaultValue: 'Keep item' })}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                setChangeAttempted(true);
                if (Object.keys(vaultErrors).length === 0) void handleChangePassword();
              }}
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
