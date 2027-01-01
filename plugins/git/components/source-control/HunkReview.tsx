import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getGitHost } from '../git-host/get-git-host';

/**
 * Per-hunk agent-diff review (.agents/requirements/context-bus.md §7 slice 4):
 * accept stages exactly that hunk, reject reverse-applies it away.
 * The server re-derives the patch from the live diff; this component
 * names only {path, staged, hunkIndex}.
 */
export function HunkReview({
  path,
  staged,
  ignoreWhitespace = false,
}: {
  path: string;
  staged: boolean;
  ignoreWhitespace?: boolean;
}) {
  const { t } = useTranslation();
  const trpc = getGitHost().useGitApi();
  const queryClient = useQueryClient();
  const hunks = useQuery(trpc.git.hunks.queryOptions({ path, staged, ignoreWhitespace }));
  const apply = useMutation(
    trpc.git.applyHunk.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          predicate: (query) => Array.isArray(query.queryKey[0]) && query.queryKey[0][0] === 'git',
        });
      },
      onError: (error) =>
        toast.add({
          title: t('contextBus.hunkFailed', { defaultValue: 'Hunk action failed' }),
          description: error.message,
        }),
    }),
  );

  if (hunks.isPending || hunks.isError || hunks.data.hunks.length === 0) return null;
  return (
    <div className="grid gap-1.5 p-2">
      <p className="text-caption font-medium tracking-wide text-muted-foreground uppercase">
        {t('contextBus.hunkReview', { defaultValue: 'Review hunks' })} ({hunks.data.hunks.length})
      </p>
      {hunks.data.hunks.map((hunk) => (
        <div key={hunk.header} className="rounded-md border border-border">
          <div className="flex items-center gap-1.5 px-2 py-1">
            <span className="min-w-0 flex-1 truncate font-mono text-caption">{hunk.header}</span>
            <Badge variant="outline" className="px-1 font-mono text-mini">
              +{hunk.additions} −{hunk.deletions}
            </Badge>
            {!staged ? (
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-1.5 text-xs"
                disabled={apply.isPending}
                onClick={() =>
                  apply.mutate({ path, staged, hunkIndex: hunk.index, action: 'accept' })
                }
              >
                <Check className="size-3.5" />
                {t('contextBus.stageHunk', { defaultValue: 'Stage hunk' })}
              </Button>
            ) : null}
            {staged ? (
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-1.5 text-xs"
                disabled={apply.isPending}
                onClick={() =>
                  apply.mutate({ path, staged, hunkIndex: hunk.index, action: 'unstage' })
                }
              >
                {t('contextBus.unstageHunk', { defaultValue: 'Unstage hunk' })}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              className="h-6 px-1.5 text-xs"
              disabled={apply.isPending}
              onClick={() =>
                apply.mutate({ path, staged, hunkIndex: hunk.index, action: 'reject' })
              }
            >
              <X className="size-3.5" />
              {t('contextBus.discardHunk', { defaultValue: 'Discard hunk' })}
            </Button>
          </div>
          <pre className="max-h-40 overflow-auto px-2 pb-1.5 font-mono text-caption whitespace-pre">
            {hunk.lines.map((line) => (
              <div
                key={`${hunk.header}:${line}:${hunk.lines.indexOf(line)}`}
                className={
                  line.startsWith('+')
                    ? 'text-success'
                    : line.startsWith('-')
                      ? 'text-destructive'
                      : 'text-muted-foreground'
                }
              >
                {line || ' '}
              </div>
            ))}
          </pre>
        </div>
      ))}
    </div>
  );
}
