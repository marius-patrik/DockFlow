import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import type { SaveLoginCandidate } from '@dockflow/plugin-keychain/functions/keychain-autofill';
import { useTranslation } from 'react-i18next';
import { Key } from './icon';

/**
 * "Save this login?" prompt, shown when the browser integration reports a
 * submitted login that is new or whose password changed (see
 * `detectSaveCandidate`). The password is never displayed.
 */
export function SaveLoginPrompt({
  candidate,
  onSave,
  onDismiss,
}: {
  candidate: SaveLoginCandidate | null;
  onSave: (candidate: SaveLoginCandidate) => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={candidate !== null} onOpenChange={(open) => !open && onDismiss()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Key className="size-(--icon-size-lg)" />
            {candidate?.reason === 'changed'
              ? t('keychain.autofill.updateTitle', { defaultValue: 'Update saved password?' })
              : t('keychain.autofill.saveTitle', { defaultValue: 'Save this login?' })}
          </DialogTitle>
          <DialogDescription>
            {candidate?.reason === 'changed'
              ? t('keychain.autofill.updateDescription', {
                  defaultValue:
                    'The password for {{username}} on {{host}} changed. Update the saved login?',
                  username: candidate?.username ?? '',
                  host: candidate?.host ?? '',
                })
              : t('keychain.autofill.saveDescription', {
                  defaultValue: 'Save the login for {{username}} on {{host}} to your vault?',
                  username: candidate?.username ?? '',
                  host: candidate?.host ?? '',
                })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onDismiss}>
            {t('keychain.autofill.notNow', { defaultValue: 'Not now' })}
          </Button>
          <Button onClick={() => candidate && onSave(candidate)}>
            <Key className="size-4" />
            {candidate?.reason === 'changed'
              ? t('keychain.autofill.update', { defaultValue: 'Update' })
              : t('keychain.autofill.save', { defaultValue: 'Save login' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
