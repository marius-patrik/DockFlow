import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import type {
  PasskeyCreateRequest,
  PasskeyGetRequest,
} from '@dockflow/plugin-keychain/functions/keychain-passkey';
import { useTranslation } from 'react-i18next';
import { Fingerprint, LockKeyhole } from './icon';

export type PasskeyConfirmRequest =
  | { kind: 'create'; origin: string; request: PasskeyCreateRequest }
  | { kind: 'get'; origin: string; request: PasskeyGetRequest; accountLabel: string };

/**
 * User-confirmation gate for the virtual authenticator. Every passkey
 * creation/assertion requested by a page must pass through here: the
 * vault must be unlocked and the user explicitly approves, seeing the
 * relying party and account. Deny is the default (Esc / backdrop).
 */
export function PasskeyConfirmDialog({
  pending,
  vaultUnlocked,
  onApprove,
  onDeny,
}: {
  pending: PasskeyConfirmRequest | null;
  vaultUnlocked: boolean;
  onApprove: () => void;
  onDeny: () => void;
}) {
  const { t } = useTranslation();
  const creating = pending?.kind === 'create';
  return (
    <Dialog open={pending !== null} onOpenChange={(open) => !open && onDeny()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Fingerprint className="size-(--icon-size-lg)" />
            {creating
              ? t('keychain.passkey.createTitle', { defaultValue: 'Create passkey?' })
              : t('keychain.passkey.getTitle', { defaultValue: 'Sign in with passkey?' })}
          </DialogTitle>
          <DialogDescription>
            {creating
              ? t('keychain.passkey.createDescription', {
                  defaultValue:
                    '{{rp}} wants to create a passkey for {{account}}. The private key stays in your encrypted vault.',
                  rp: pending?.request.rpId ?? '',
                  account:
                    pending?.kind === 'create'
                      ? pending.request.userName || pending.request.userDisplayName
                      : '',
                })
              : t('keychain.passkey.getDescription', {
                  defaultValue: '{{rp}} wants you to sign in as {{account}}.',
                  rp: pending?.request.rpId ?? '',
                  account: pending?.kind === 'get' ? pending.accountLabel : '',
                })}
          </DialogDescription>
        </DialogHeader>
        <dl className="flex flex-col gap-1 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">
              {t('keychain.passkey.site', { defaultValue: 'Site' })}
            </dt>
            <dd className="font-mono text-sm break-all">{pending?.origin}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">
              {t('keychain.field.rpId', { defaultValue: 'Relying party (domain)' })}
            </dt>
            <dd className="font-mono text-sm break-all">{pending?.request.rpId}</dd>
          </div>
        </dl>
        {!vaultUnlocked ? (
          <Alert variant="destructive">
            <LockKeyhole className="size-4" />
            <AlertTitle>
              {t('keychain.passkey.lockedTitle', { defaultValue: 'Vault is locked' })}
            </AlertTitle>
            <AlertDescription>
              {t('keychain.passkey.lockedDescription', {
                defaultValue: 'Unlock your vault in the Keychain panel, then try again.',
              })}
            </AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onDeny}>
            {t('keychain.deny', { defaultValue: 'Deny' })}
          </Button>
          <Button disabled={!vaultUnlocked} onClick={onApprove}>
            <Fingerprint className="size-4" />
            {creating
              ? t('keychain.passkey.create', { defaultValue: 'Create passkey' })
              : t('keychain.passkey.signIn', { defaultValue: 'Sign in' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
