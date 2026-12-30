import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from './github-error-toast';
import { splitRepo } from './split-repo';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function DangerZone({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const settings = useQuery(trpc.integrations.githubRepoSettings.queryOptions(base));
  const [newOwner, setNewOwner] = useState('');
  const [confirm, setConfirm] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [transferSubmitted, setTransferSubmitted] = useState(false);
  const transferErrors = transferSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'transfer-new-owner',
            label: t('repository.settingsPage.newOwnerPlaceholder'),
            value: newOwner,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const update = useMutation(
    trpc.integrations.githubUpdateRepoSettings.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.updateRepoFailed')),
    }),
  );
  const transfer = useMutation(
    trpc.integrations.githubTransferRepo.mutationOptions({
      onSuccess: (result) => {
        setNewOwner('');
        invalidate();
        toast.add({
          title: t('repository.settingsPage.transferredToast', { name: result.fullName }),
        });
      },
      onError: githubErrorToast(t('repository.settingsPage.transferFailed')),
    }),
  );
  const submitTransfer = () => {
    setTransferSubmitted(true);
    if (!newOwner.trim()) return focusFormField('transfer-new-owner');
    setTransferSubmitted(false);
    transfer.mutate({ ...base, newOwner: newOwner.trim() });
  };
  const remove = useMutation(
    trpc.integrations.githubDeleteRepo.mutationOptions({
      onSuccess: () => {
        setDeleteOpen(false);
        invalidate();
        toast.add({ title: t('repository.settingsPage.deletedToast') });
      },
      onError: githubErrorToast(t('repository.settingsPage.deleteRepoFailed')),
    }),
  );

  return (
    <section className="rounded-md border border-destructive/50">
      <header className="border-b border-destructive/50 bg-destructive/5 px-3 py-2">
        <h3 className="text-sm font-medium text-destructive">
          {t('repository.settingsPage.dangerTitle')}
        </h3>
      </header>
      <div className="grid gap-3 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm">
            {settings.data?.archived
              ? t('repository.settingsPage.unarchiveTitle')
              : t('repository.settingsPage.archiveTitle')}
            <span className="block text-xs text-muted-foreground">
              {t('repository.settingsPage.archivedNote')}
            </span>
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={update.isPending || !settings.data}
            onClick={() => update.mutate({ ...base, archived: !settings.data?.archived })}
          >
            {settings.data?.archived
              ? t('repository.settingsPage.unarchive')
              : t('repository.settingsPage.archive')}
          </Button>
        </div>
        <FormErrorSummary errors={transferErrors} />
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm">
            {t('repository.settingsPage.transferTitle')}
            <span className="block text-xs text-muted-foreground">
              {t('repository.settingsPage.transferDesc')}
            </span>
          </p>
          <div className="grid gap-1 text-xs text-muted-foreground">
            <label htmlFor="transfer-new-owner">
              {t('repository.settingsPage.newOwnerPlaceholder')}
              <RequiredMark />
            </label>
            <Input
              id="transfer-new-owner"
              value={newOwner}
              onChange={(event) => setNewOwner(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitTransfer()}
              aria-required="true"
              aria-invalid={transferErrors.length > 0 || undefined}
              aria-describedby={transferErrors.length > 0 ? 'transfer-new-owner-error' : undefined}
              className="h-7 w-44"
            />
            {transferErrors[0] ? (
              <p id="transfer-new-owner-error" className="text-destructive">
                {transferErrors[0].message}
              </p>
            ) : null}
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={transfer.isPending}
            onClick={submitTransfer}
          >
            {t('repository.settingsPage.transfer')}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm">
            {t('repository.settingsPage.deleteTitle')}
            <span className="block text-xs text-muted-foreground">
              {t('repository.settingsPage.deleteDesc')}
            </span>
          </p>
          <Button size="sm" variant="destructive" onClick={() => setDeleteOpen(true)}>
            {t('repository.settingsPage.deleteRepo')}
          </Button>
        </div>
      </div>
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('repository.settingsPage.deleteDialogTitle', { name: fullName })}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t('repository.settingsPage.typeToConfirmBefore')} <code>{base.repo}</code>{' '}
            {t('repository.settingsPage.typeToConfirmAfter')}
          </p>
          <Input
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder={base.repo}
            aria-label={t('repository.settingsPage.confirmAria')}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              {t('repository.settingsPage.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={confirm !== base.repo || remove.isPending}
              onClick={() => remove.mutate({ ...base, confirmName: confirm })}
            >
              {t('repository.settingsPage.deletePermanently')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
