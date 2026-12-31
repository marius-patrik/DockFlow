import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from '../github-error-toast';
import { splitRepo } from '../split-repo';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';

/** Pending deployment approvals for the expanded run (slice 7, §7). */
export function PendingDeployments({ fullName, runId }: { fullName: string; runId: number }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const pending = useQuery(
    trpc.integrations.githubPendingDeployments.queryOptions({ ...base, runId }),
  );
  const review = useMutation(
    trpc.integrations.githubReviewPendingDeployments.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.actions.deploymentReviewSubmitted') });
        invalidate();
      },
      onError: githubErrorToast(t('repository.actions.couldNotReviewDeployment')),
    }),
  );
  if (!pending.data?.items.length) return null;
  return (
    <div className="grid gap-1 py-1">
      <h4 className="text-xs font-semibold text-muted-foreground">
        {t('repository.actions.pendingDeployments')}
      </h4>
      {pending.data.items.map((item) => (
        <div key={item.environmentId} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate">
            {item.environmentName}
            {item.waitTimer > 0 ? (
              <span className="ms-2 text-xs text-muted-foreground">
                {t('repository.actions.waitTimer', { minutes: item.waitTimer })}
              </span>
            ) : null}
          </span>
          <Button
            size="sm"
            disabled={!item.currentUserCanApprove || review.isPending}
            onClick={() =>
              review.mutate({
                ...base,
                runId,
                environmentIds: item.environmentId ? [item.environmentId] : [],
                state: 'approved',
              })
            }
          >
            {t('repository.actions.approve')}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={!item.currentUserCanApprove || review.isPending}
            onClick={() =>
              review.mutate({
                ...base,
                runId,
                environmentIds: item.environmentId ? [item.environmentId] : [],
                state: 'rejected',
              })
            }
          >
            {t('repository.actions.reject')}
          </Button>
        </div>
      ))}
    </div>
  );
}
