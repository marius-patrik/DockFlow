import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelError } from '@/components/panel-error';
import { PanelLoading } from '@/components/panel-loading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { dataJobActions } from '@/lib/async-data-jobs/data-job-actions';
import { queuedJobNotice } from '@/lib/async-data-jobs/queued-job-notice';
import { resolveDataJobMode } from '@/lib/async-data-jobs/resolve-data-job-mode';
import { signOut } from '@/lib/auth-client';
import { useTRPC } from '@/lib/trpc';
import { useSetting } from '../lib/use-setting';

/**
 * Preferences → Account: erase this account (database.md §2). The
 * preview names every shared workspace that needs a transfer target
 * before anything can happen; the email re-type is the confirmation.
 * The server re-plans fail-closed in the erasure transaction — this
 * surface only collects the choices, it grants nothing. Erasure runs
 * immediately or as a background job (`general.dataJobMode` chooses
 * which actions are offered); the queued job re-plans fail-closed at
 * execution, so a queued erasure can still refuse visibly.
 */
export function AccountErasure() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const preview = useQuery(trpc.admin.accountErasurePreview.queryOptions());
  const actions = dataJobActions(resolveDataJobMode(useSetting('general.dataJobMode')));
  const [confirmEmail, setConfirmEmail] = useState('');
  const [queued, setQueued] = useState<string | null>(null);
  const [transfers, setTransfers] = useState<Record<string, string>>({});
  const erase = useMutation(
    trpc.admin.eraseMyAccount.mutationOptions({
      onSuccess: async () => {
        toast.add({ title: t('accountErasure.done') });
        await signOut().catch((error) => {
          ignoreCaughtError(
            'sign out after account erasure',
            error,
            'the account is already erased; the reload follows either way',
          );
        });
        window.location.reload();
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );

  const eraseQueued = useMutation(
    trpc.admin.eraseMyAccountAsync.mutationOptions({
      onSuccess: (result) => {
        const notice = t(
          queuedJobNotice(result) === 'already-queued'
            ? 'accountErasure.alreadyQueued'
            : 'accountErasure.queued',
          { jobId: result.jobId },
        );
        setQueued(notice);
        toast.add({ title: notice });
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );

  if (preview.isLoading) return <PanelLoading label={t('accountErasure.loading')} />;
  if (preview.isError || !preview.data) {
    return <PanelError title={t('accountErasure.loadError')} error={preview.error} />;
  }
  const data = preview.data;
  const installOwnerBlocked = data.refusals.some((refusal) => refusal.code === 'install-owner');
  const missingTransfers = data.sharedOwnedWorkspaces.filter(
    (workspace) => !transfers[workspace.id],
  );
  const emailMatches = confirmEmail.trim().toLowerCase() === data.email.toLowerCase();
  const blockedReason = installOwnerBlocked
    ? t('accountErasure.installOwnerBlocked')
    : missingTransfers.length > 0
      ? t('accountErasure.transferRequired')
      : !emailMatches
        ? t('accountErasure.emailRequired', { email: data.email })
        : null;

  return (
    <div className="flex max-w-xl flex-col gap-4 p-4">
      <div>
        <p className="text-base font-semibold">{t('accountErasure.title')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('accountErasure.description')}</p>
      </div>
      {data.sharedOwnedWorkspaces.map((workspace) => (
        <div key={workspace.id} className="flex flex-col gap-1 text-sm">
          <span>{t('accountErasure.transferLabel', { slug: workspace.slug })}</span>
          <Select
            value={transfers[workspace.id] ?? ''}
            onValueChange={(value) =>
              setTransfers((current) => ({ ...current, [workspace.id]: value ?? '' }))
            }
          >
            <SelectTrigger aria-label={t('accountErasure.transferLabel', { slug: workspace.slug })}>
              <SelectValue placeholder={t('accountErasure.transferPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              {workspace.members.map((member) => (
                <SelectItem key={member.userId} value={member.userId}>
                  {member.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ))}
      <label htmlFor="account-erasure-email" className="flex flex-col gap-1 text-sm">
        <span>{t('accountErasure.emailLabel', { email: data.email })}</span>
        <Input
          id="account-erasure-email"
          type="email"
          autoComplete="off"
          value={confirmEmail}
          onChange={(event) => setConfirmEmail(event.target.value)}
          aria-label={t('accountErasure.emailLabel', { email: data.email })}
        />
      </label>
      {blockedReason ? <p className="text-sm text-muted-foreground">{blockedReason}</p> : null}
      <div className="flex flex-wrap gap-2">
        {actions.immediate ? (
          <Button
            variant="destructive"
            disabled={blockedReason !== null || erase.isPending || eraseQueued.isPending}
            onClick={() =>
              erase.mutate({
                confirmEmail,
                transfers: data.sharedOwnedWorkspaces.map((workspace) => ({
                  workspaceId: workspace.id,
                  toUserId: transfers[workspace.id] ?? '',
                })),
              })
            }
          >
            {erase.isPending ? t('accountErasure.erasing') : t('accountErasure.action')}
          </Button>
        ) : null}
        {actions.background ? (
          <Button
            variant="destructive"
            disabled={blockedReason !== null || erase.isPending || eraseQueued.isPending}
            onClick={() =>
              eraseQueued.mutate({
                confirmEmail,
                transfers: data.sharedOwnedWorkspaces.map((workspace) => ({
                  workspaceId: workspace.id,
                  toUserId: transfers[workspace.id] ?? '',
                })),
              })
            }
          >
            {eraseQueued.isPending
              ? t('accountErasure.queueing')
              : t('accountErasure.queuedAction')}
          </Button>
        ) : null}
      </div>
      {queued ? (
        <p role="status" className="text-sm text-muted-foreground">
          {queued}
        </p>
      ) : null}
    </div>
  );
}
