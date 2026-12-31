import { Button } from '@dockflow/lib/components/ui/button';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from '../github-error-toast';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { REACTIONS } from './thread-meta-types';

export function ReactionsBar({
  owner,
  repo,
  number,
  commentId,
}: {
  owner: string;
  repo: string;
  number: number;
  commentId?: number;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const viewer = useQuery(trpc.integrations.githubViewer.queryOptions());
  const reactions = useQuery(
    trpc.integrations.githubReactions.queryOptions({ owner, repo, number, commentId }),
  );
  const setReaction = useMutation(
    trpc.integrations.githubSetReaction.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.thread.couldNotUpdateReaction')),
    }),
  );
  const items = reactions.data?.items ?? [];
  return (
    <span className="flex flex-wrap items-center gap-1">
      {REACTIONS.map(([content, glyph]) => {
        const matching = items.filter((reaction) => reaction.content === content);
        const mine = matching.find((reaction) => reaction.user?.login === viewer.data?.login);
        return (
          <Button
            variant="outline"
            size="default"
            key={content}
            type="button"
            aria-pressed={Boolean(mine)}
            aria-label={t('repository.thread.react', { content })}
            disabled={setReaction.isPending}
            onClick={() =>
              setReaction.mutate({
                owner,
                repo,
                number,
                commentId,
                content: content as '+1',
                add: !mine,
                reactionId: mine?.id,
              })
            }
            className={cn(
              'rounded-full border px-1.5 py-0.5 text-caption',
              mine
                ? 'border-info/60 bg-info/10 font-semibold'
                : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {glyph}
            {matching.length ? ` ${matching.length}` : ''}
          </Button>
        );
      })}
    </span>
  );
}
