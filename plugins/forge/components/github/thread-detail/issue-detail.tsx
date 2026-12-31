import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../../functions/github-route';
import { CommentCard } from '../comment-card';
import { CommentComposer } from '../comment-composer';
import { CommentMinimize } from '../comment-minimize';
import { IssueRelations } from '../issue-relations';
import { LabelChips } from '../label-chips';
import { relativeTime } from '../relative-time';
import { splitRepo } from '../split-repo';
import { StateBadge } from '../state-badge';
import { CommentTools, EditThread, ThreadMeta } from '../thread-meta';
import { UserChip } from '../user-chip';
import { BackBar } from './back-bar';
import { useComment } from './use-comment';

export function IssueDetail({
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
  const issue = useQuery(trpc.integrations.githubIssue.queryOptions({ owner, repo, number }));
  const comment = useComment();
  const update = useMutation(
    trpc.integrations.githubUpdateIssue.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({
          title: t('repository.thread.couldNotUpdateIssue'),
          description: error.message,
        }),
    }),
  );

  if (issue.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (issue.isError)
    return <PanelError title={t('repository.thread.couldNotLoadIssue')} error={issue.error} />;
  const data = issue.data;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BackBar fullName={fullName} tab="issues" navigate={navigate}>
        <StateBadge state={data.state} />
        <Button
          size="sm"
          variant="outline"
          className="ms-auto h-7"
          disabled={update.isPending}
          onClick={() =>
            update.mutate({
              owner,
              repo,
              number,
              state: data.state === 'open' ? 'closed' : 'open',
            })
          }
        >
          {data.state === 'open'
            ? t('repository.thread.closeIssue')
            : t('repository.thread.reopenIssue')}
        </Button>
      </BackBar>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold">
              {data.title} <span className="font-normal text-muted-foreground">#{data.number}</span>
            </h2>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <UserChip user={data.author} />{' '}
              {t('repository.thread.opened', { time: relativeTime(data.createdAt) })}
              <LabelChips labels={data.labels} />
              {data.milestone ? <Badge variant="outline">{data.milestone}</Badge> : null}
              {data.assignees.length ? (
                <span className="flex items-center gap-1">
                  {t('repository.thread.assigned')}
                  {data.assignees.map((assignee) =>
                    assignee ? <UserChip key={assignee.login} user={assignee} /> : null,
                  )}
                </span>
              ) : null}
            </span>
          </div>
          <EditThread
            owner={owner}
            repo={repo}
            number={number}
            kind="issue"
            title={data.title}
            body={data.body}
            state={data.state}
          />
          <ThreadMeta
            owner={owner}
            repo={repo}
            number={number}
            kind="issue"
            labels={data.labels}
            assignees={data.assignees}
            milestoneTitle={data.milestone}
            locked={data.locked}
          />
          <IssueRelations
            owner={owner}
            repo={repo}
            number={number}
            title={data.title}
            navigate={navigate}
          />
          <CommentCard author={data.author} createdAt={data.createdAt} body={data.body} />
          {data.comments.map((item) => (
            <div key={item.id} className="grid gap-1">
              <CommentMinimize subjectId={item.nodeId} state={item}>
                <div className="grid gap-1">
                  <CommentCard author={item.author} createdAt={item.createdAt} body={item.body} />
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
          {data.locked ? (
            <p className="text-sm text-muted-foreground">
              {t('repository.thread.lockedConversation')}
            </p>
          ) : (
            <CommentComposer
              pending={comment.isPending}
              onSubmit={(body) => comment.mutate({ owner, repo, number, body })}
            />
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
