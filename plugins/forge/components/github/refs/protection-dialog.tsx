import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { splitRepo } from '../split-repo';
import { requestFailed } from './request-failed';
import { useInvalidate } from './use-invalidate';

export function ProtectionDialog({
  fullName,
  branch,
  onClose,
}: {
  fullName: string;
  branch: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = useTRPC();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const protection = useQuery(
    trpc.integrations.githubBranchProtection.queryOptions({ ...base, branch }),
  );
  const [reviews, setReviews] = useState(1);
  const [admins, setAdmins] = useState(false);
  const [force, setForce] = useState(false);
  const [deletions, setDeletions] = useState(false);
  const update = useMutation(
    trpc.integrations.githubUpdateBranchProtection.mutationOptions({
      onSuccess: () => {
        invalidate();
        onClose();
        toast.add({ title: t('repository.refs.protectionUpdated') });
      },
      onError,
    }),
  );
  const data = protection.data;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('repository.refs.protectionTitle', { branch })}</DialogTitle>
        </DialogHeader>
        {protection.isPending ? (
          <Skeleton className="h-24" />
        ) : protection.isError ? (
          <PanelError
            title={t('repository.refs.couldNotLoadProtection')}
            error={protection.error}
          />
        ) : data?.protected ? (
          <dl className="grid gap-1 text-sm">
            <p>
              {data.requiredReviews
                ? t('repository.refs.requiredReviews', { count: data.requiredReviews.count })
                : t('repository.refs.requiredReviewsNone')}
            </p>
            <p>
              {t('repository.refs.statusChecks', {
                value: data.requiredStatusChecks
                  ? data.requiredStatusChecks.contexts.join(', ') || t('repository.refs.required')
                  : t('repository.refs.none'),
              })}
            </p>
            <p>
              {t('repository.refs.enforceAdmins', {
                value: t(data.enforceAdmins ? 'repository.refs.yes' : 'repository.refs.no'),
              })}
            </p>
            <p>
              {t('repository.refs.linearHistory', {
                value: t(data.requiredLinearHistory ? 'repository.refs.yes' : 'repository.refs.no'),
              })}
            </p>
            <p>
              {t('repository.refs.forcePushes', {
                value: t(
                  data.allowForcePushes ? 'repository.refs.allowed' : 'repository.refs.blocked',
                ),
              })}
            </p>
            <p>
              {t('repository.refs.deletions', {
                value: t(
                  data.allowDeletions ? 'repository.refs.allowed' : 'repository.refs.blocked',
                ),
              })}
            </p>
            <p>
              {t('repository.refs.conversationResolution', {
                value: t(
                  data.requiredConversationResolution
                    ? 'repository.refs.required'
                    : 'repository.refs.no',
                ),
              })}
            </p>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">{t('repository.refs.noProtection')}</p>
        )}
        <div className="grid gap-2 text-sm">
          <label className="flex items-center gap-2" htmlFor="branch-required-reviews">
            {t('repository.refs.requiredApprovingReviews')}
            <NumericInput
              id="branch-required-reviews"
              min={0}
              max={6}
              step={1}
              value={reviews}
              onChange={setReviews}
              className="h-8 w-20"
            />
          </label>
          {(
            [
              [t('repository.refs.enforceAdminsLabel'), admins, setAdmins],
              [t('repository.refs.allowForcePushes'), force, setForce],
              [t('repository.refs.allowDeletions'), deletions, setDeletions],
            ] as const
          ).map(([label, value, setter]) => (
            <label key={label} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={value}
                onChange={(event) => setter(event.target.checked)}
              />
              {label}
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.refs.cancel')}
          </Button>
          <Button
            disabled={update.isPending}
            onClick={() =>
              update.mutate({
                ...base,
                branch,
                requiredReviewCount: Math.round(reviews),
                enforceAdmins: admins,
                allowForcePushes: force,
                allowDeletions: deletions,
              })
            }
          >
            {t('repository.refs.saveProtection')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
