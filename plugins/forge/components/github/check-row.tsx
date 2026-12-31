import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  LoaderCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { annotationLevelLabel } from './annotation-level-label';
import { checkStateLabel } from './check-state-label';
import { relativeTime } from './relative-time';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function CheckRow({
  owner,
  repo,
  check,
}: {
  owner: string;
  repo: string;
  check: {
    id: number;
    name: string;
    status: string;
    conclusion: string | null;
    startedAt: string | null;
    completedAt: string | null;
  };
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [expanded, setExpanded] = useState(false);
  const detail = useQuery(
    trpc.integrations.githubCheckDetail.queryOptions(
      { owner, repo, checkRunId: check.id },
      { enabled: expanded },
    ),
  );
  const rerun = useMutation(
    trpc.integrations.githubRerunCheck.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          title:
            data.scope === 'check'
              ? t('repository.readiness.checkRerequested')
              : data.scope === 'workflow'
                ? t('repository.readiness.workflowRerun')
                : t('repository.readiness.failedJobsRerun'),
        });
        invalidate();
      },
      onError: (error) =>
        toast.add({ title: t('repository.readiness.couldNotRerun'), description: error.message }),
    }),
  );
  const failed = check.status === 'completed' && check.conclusion !== 'success';

  return (
    <div className="grid gap-1 rounded-md border border-border px-2 py-1.5">
      <div className="flex items-center gap-2 text-sm">
        {check.status !== 'completed' ? (
          <LoaderCircle className="size-4 shrink-0 animate-spin text-warning" />
        ) : check.conclusion === 'success' ? (
          <CheckCircle2 className="size-4 shrink-0 text-success" />
        ) : (
          <XCircle className="size-4 shrink-0 text-destructive" />
        )}
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-expanded={expanded}
          className="flex min-w-0 items-center gap-1 text-start hover:underline"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? (
            <ChevronDown className="size-3.5 shrink-0" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" />
          )}
          <span className="min-w-0 truncate">{check.name}</span>
        </Button>
        <span className="ms-auto flex shrink-0 items-center gap-1.5">
          {check.completedAt ? (
            <span className="text-xs text-muted-foreground">{relativeTime(check.completedAt)}</span>
          ) : null}
          <Badge variant="outline">{checkStateLabel(t, check.conclusion ?? check.status)}</Badge>
        </span>
      </div>
      {expanded ? (
        detail.isPending ? (
          <Skeleton className="h-16 w-auto" />
        ) : detail.isError ? (
          <p className="text-xs text-muted-foreground">
            {t('repository.readiness.checkDetailUnavailable', { message: detail.error.message })}
          </p>
        ) : (
          <div className="grid gap-2 text-xs">
            <span className="text-muted-foreground">
              {detail.data.appName ? `${detail.data.appName} · ` : ''}
              {detail.data.output.annotationsCount === 1
                ? t('repository.readiness.annotationsOne')
                : t('repository.readiness.annotationsMany', {
                    count: detail.data.output.annotationsCount,
                  })}
              {detail.data.annotationSummary.failure
                ? ` ${
                    detail.data.annotationSummary.failure === 1
                      ? t('repository.readiness.failuresOne')
                      : t('repository.readiness.failuresMany', {
                          count: detail.data.annotationSummary.failure,
                        })
                  }`
                : ''}
            </span>
            {detail.data.output.title ? (
              <p className="font-medium">{detail.data.output.title}</p>
            ) : null}
            {detail.data.output.summary ? (
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted/40 px-2 py-1.5 font-mono text-caption">
                {detail.data.output.summary}
              </pre>
            ) : null}
            {detail.data.output.text ? (
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-muted/40 px-2 py-1.5 font-mono text-caption">
                {detail.data.output.text}
              </pre>
            ) : null}
            {detail.data.annotations.map((annotation) => (
              <div
                key={`${annotation.path}:${annotation.startLine}:${annotation.endLine}:${annotation.title ?? ''}:${annotation.message}`}
                className="grid gap-0.5 rounded bg-muted/40 px-2 py-1.5"
              >
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">
                    {annotationLevelLabel(t, annotation.annotationLevel ?? 'notice')}
                  </Badge>
                  <span className="font-mono text-caption">
                    {annotation.path}:{annotation.startLine}
                    {annotation.endLine !== annotation.startLine ? `-${annotation.endLine}` : ''}
                  </span>
                  {annotation.title ? (
                    <span className="font-medium">{annotation.title}</span>
                  ) : null}
                </span>
                <span className="whitespace-pre-wrap">{annotation.message}</span>
              </div>
            ))}
            <span className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="h-7"
                disabled={rerun.isPending}
                onClick={() => rerun.mutate({ owner, repo, checkRunId: check.id, scope: 'check' })}
              >
                <RefreshCw className="size-3.5" /> {t('repository.readiness.rerequestCheck')}
              </Button>
              {detail.data.actionsRunId !== null ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7"
                    disabled={rerun.isPending}
                    onClick={() =>
                      rerun.mutate({ owner, repo, checkRunId: check.id, scope: 'workflow' })
                    }
                  >
                    <RefreshCw className="size-3.5" /> {t('repository.readiness.rerunWorkflow')}
                  </Button>
                  {failed ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7"
                      disabled={rerun.isPending}
                      onClick={() =>
                        rerun.mutate({ owner, repo, checkRunId: check.id, scope: 'failed-jobs' })
                      }
                    >
                      <RefreshCw className="size-3.5" /> {t('repository.readiness.rerunFailedJobs')}
                    </Button>
                  ) : null}
                </>
              ) : null}
            </span>
          </div>
        )
      ) : null}
    </div>
  );
}
