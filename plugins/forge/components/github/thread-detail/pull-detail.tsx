import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import type { GitHubRoute } from '@dockflow/lib/github-route';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { GitMerge, GitPullRequest } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckRow } from '../check-row';
import { CommentCard } from '../comment-card';
import { CommentComposer } from '../comment-composer';
import { CommentMinimize } from '../comment-minimize';
import { LabelChips } from '../label-chips';
import { MergeReadiness } from '../merge-readiness';
import { PrFiles } from '../pr-files';
import { relativeTime } from '../relative-time';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { StateBadge } from '../state-badge';
import { CommentTools, EditThread, ThreadMeta } from '../thread-meta';
import { UserChip } from '../user-chip';
import { BackBar } from './back-bar';
import { InlineCommentForm } from './inline-comment-form';
import { ReviewPanel } from './review-panel';
import type { QueuedReviewComment } from './thread-detail-types';
import { useComment } from './use-comment';

export function PullDetail({
  fullName,
  number,
  navigate,
}: {
  fullName: string;
  number: number;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { owner, repo } = splitRepo(fullName);
  const [mergeMethod, setMergeMethod] = useState<'merge' | 'squash' | 'rebase'>('merge');
  const [section, setSection] = useState<'conversation' | 'files' | 'checks'>('conversation');
  const [queued, setQueued] = useState<QueuedReviewComment[]>([]);
  const [pendingReviewId, setPendingReviewId] = useState<number | null>(null);
  const pull = useQuery(trpc.integrations.githubPullRequest.queryOptions({ owner, repo, number }));
  const comment = useComment();
  const merge = useMutation(
    trpc.integrations.githubMergePullRequest.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: data.merged ? t('repository.thread.pullMerged') : data.message });
        fireAndForget(
          'refresh GitHub queries after merging a pull request',
          queryClient.invalidateQueries(trpc.integrations.pathFilter()),
        );
      },
      onError: (error) =>
        toast.add({ title: t('repository.thread.couldNotMerge'), description: error.message }),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateIssue.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({ title: t('repository.thread.couldNotUpdatePull'), description: error.message }),
    }),
  );

  if (pull.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (pull.isError)
    return <PanelError title={t('repository.thread.couldNotLoadPull')} error={pull.error} />;
  const data = pull.data;
  const checksPassed = data.checks.filter((check) => check.conclusion === 'success').length;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BackBar fullName={fullName} tab="pulls" navigate={navigate}>
        <StateBadge state={data.merged ? 'merged' : data.state} draft={data.draft} />
        {data.state === 'open' && !data.merged ? (
          <span className="ms-auto flex items-center gap-1.5">
            <ChoiceSelect
              aria-label={t('repository.thread.mergeMethod')}
              className={selectClassName}
              value={mergeMethod}
              onValueChange={(event) => setMergeMethod(event as typeof mergeMethod)}
            >
              <option value="merge">{t('repository.thread.mergeCommit')}</option>
              <option value="squash">{t('repository.thread.squash')}</option>
              <option value="rebase">{t('repository.thread.rebase')}</option>
            </ChoiceSelect>
            <Button
              size="sm"
              className="h-7"
              disabled={merge.isPending || data.draft || data.mergeable === false}
              onClick={() => merge.mutate({ owner, repo, number, method: mergeMethod })}
            >
              <GitMerge className="size-3.5" /> {t('repository.thread.merge')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={update.isPending}
              onClick={() => update.mutate({ owner, repo, number, state: 'closed' })}
            >
              {t('repository.thread.close')}
            </Button>
          </span>
        ) : null}
      </BackBar>
      <div className="flex items-center gap-1 px-3 pt-2">
        {(
          [
            ['conversation', t('repository.thread.conversation')],
            ['files', t('repository.thread.filesCount', { count: data.changedFiles })],
            [
              'checks',
              t('repository.thread.checksCount', {
                passed: checksPassed,
                total: data.checks.length,
              }),
            ],
          ] as const
        ).map(([value, label]) => (
          <Button
            variant="secondary"
            size="sm"
            key={value}
            type="button"
            data-highlight-active={section === value || undefined}
            aria-pressed={section === value}
            onClick={() => setSection(value)}
            className={cn(
              'rounded-md px-2 py-1 text-xs hover:bg-accent',
              section === value ? 'font-medium' : 'text-muted-foreground',
            )}
          >
            {label}
          </Button>
        ))}
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold">
              {data.title} <span className="font-normal text-muted-foreground">#{data.number}</span>
            </h2>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <GitPullRequest className="size-3.5" />
              <UserChip user={data.author} /> {data.headRef} → {data.baseRef} ·{' '}
              {t('repository.thread.commitsCount', { count: data.commits })} ·{' '}
              <span className="text-success">+{data.additions}</span>{' '}
              <span className="text-destructive">−{data.deletions}</span>
              <LabelChips labels={data.labels} />
              {data.requestedReviewers.length ? (
                <span className="flex items-center gap-1">
                  {t('repository.thread.reviewers')}
                  {data.requestedReviewers.map((reviewer) =>
                    reviewer ? <UserChip key={reviewer.login} user={reviewer} /> : null,
                  )}
                </span>
              ) : null}
            </span>
          </div>

          {section === 'conversation' ? (
            <>
              <EditThread
                owner={owner}
                repo={repo}
                number={number}
                kind="pull"
                title={data.title}
                body={data.body}
                state={data.state}
              />
              <MergeReadiness owner={owner} repo={repo} number={number} navigate={navigate} />
              <ThreadMeta
                owner={owner}
                repo={repo}
                number={number}
                kind="pull"
                labels={data.labels}
                assignees={data.assignees}
                milestoneTitle={data.milestone}
                locked={data.locked}
                draft={data.draft}
                merged={data.merged}
              />
              <CommentCard author={data.author} createdAt={data.createdAt} body={data.body} />
              {data.reviews
                .filter((review) => review.body.trim() || review.state !== 'COMMENTED')
                .map((review) => (
                  <div key={review.id} className="grid gap-1">
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <UserChip user={review.author} />
                      <Badge variant="outline">
                        {review.state.toLowerCase().replace('_', ' ')}
                      </Badge>
                      {review.submittedAt ? relativeTime(review.submittedAt) : null}
                    </span>
                    {review.body.trim() ? (
                      <CommentCard
                        author={review.author}
                        createdAt={review.submittedAt ?? data.createdAt}
                        body={review.body}
                      />
                    ) : null}
                  </div>
                ))}
              {data.comments.map((item) => (
                <div key={item.id} className="grid gap-1">
                  <CommentMinimize subjectId={item.nodeId} state={item}>
                    <div className="grid gap-1">
                      <CommentCard
                        author={item.author}
                        createdAt={item.createdAt}
                        body={item.body}
                      />
                      <CommentTools
                        owner={owner}
                        repo={repo}
                        number={number}
                        commentId={item.id}
                        body={item.body}
                        authorLogin={item.author?.login ?? null}
                      />
                    </div>
                  </CommentMinimize>
                </div>
              ))}
              <ReviewPanel
                owner={owner}
                repo={repo}
                number={number}
                queued={queued}
                onQueuedChange={setQueued}
                pendingReviewId={pendingReviewId}
                onPendingReviewChange={setPendingReviewId}
              />
              <CommentComposer
                pending={comment.isPending}
                onSubmit={(body) => comment.mutate({ owner, repo, number, body })}
              />
            </>
          ) : section === 'files' ? (
            <>
              {queued.length ? (
                <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  {t('repository.thread.queuedNotice', {
                    count: queued.length,
                    comments: t(
                      queued.length === 1
                        ? 'repository.thread.commentOne'
                        : 'repository.thread.commentMany',
                    ),
                  })}
                </p>
              ) : null}
              <PrFiles
                owner={owner}
                repo={repo}
                number={number}
                files={data.files}
                renderFileFooter={(file) => (
                  <InlineCommentForm
                    path={file.filename}
                    onQueue={(comment) => setQueued((current) => [...current, comment])}
                  />
                )}
              />
            </>
          ) : data.checks.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('repository.thread.noChecks')}</p>
          ) : (
            data.checks.map((check) => (
              <CheckRow key={check.id} owner={owner} repo={repo} check={check} />
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
