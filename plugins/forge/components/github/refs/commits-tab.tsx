import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, GitCommitHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../../functions/github-route';
import { relativeTime } from '../relative-time';
import { splitRepo } from '../split-repo';
import { UserChip } from '../user-chip';
import { CommitDialog } from './commit-dialog';

export function CommitsTab({
  fullName,
  refName,
  defaultBranch,
  navigate,
}: {
  fullName: string;
  refName?: string | undefined;
  defaultBranch: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const base = splitRepo(fullName);
  const commits = useQuery(trpc.integrations.githubCommits.queryOptions({ ...base, ref: refName }));
  const [selected, setSelected] = useState<string | null>(null);
  if (commits.isPending) return <Skeleton className="m-3 h-24" />;
  if (commits.isError)
    return <PanelError title={t('repository.refs.couldNotLoadCommits')} error={commits.error} />;
  return (
    <ScrollArea className="h-full min-w-0">
      <div className="grid gap-0.5 p-2">
        {commits.data.items.map((commit) => (
          <Button
            variant="ghost"
            size="default"
            key={commit.sha}
            type="button"
            className="flex min-w-0 items-start gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent"
            onClick={() => setSelected(commit.sha)}
          >
            <GitCommitHorizontal className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{commit.message.split('\n')[0]}</span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <UserChip user={commit.author} />
                <span>{relativeTime(commit.date)}</span>
                {commit.verified ? (
                  <Badge variant="outline">
                    <BadgeCheck className="size-3" /> {t('repository.refs.verified')}
                  </Badge>
                ) : null}
              </span>
            </span>
            <span className="shrink-0 font-mono text-caption text-muted-foreground">
              {commit.sha.slice(0, 7)}
            </span>
          </Button>
        ))}
      </div>
      {selected ? (
        <CommitDialog
          fullName={fullName}
          sha={selected}
          defaultBranch={defaultBranch}
          navigate={navigate}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </ScrollArea>
  );
}
