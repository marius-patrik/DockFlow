import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { GitFork, Star } from 'lucide-react';
import type { DiscoveryRepo, Navigate } from './explore';

export function DiscoveryRepoRows({
  items,
  navigate,
  empty,
}: {
  items: DiscoveryRepo[];
  navigate: Navigate;
  empty: string;
}) {
  if (!items.length) return <p className="px-3 py-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-0.5 p-2">
      {items.map((repo) => (
        <Button
          variant="ghost"
          size="default"
          key={repo.id}
          type="button"
          onClick={() => navigate({ kind: 'repo', repo: repo.fullName, tab: 'overview' })}
          className="rounded-md px-2 py-1.5 text-start hover:bg-accent"
        >
          <span className="block truncate text-sm font-medium">{repo.fullName}</span>
          {repo.description ? (
            <span className="block truncate text-xs text-muted-foreground">{repo.description}</span>
          ) : null}
          <span className="mt-0.5 flex flex-wrap items-center gap-3 text-caption text-muted-foreground">
            {repo.language ? <span>{repo.language}</span> : null}
            <span className="inline-flex items-center gap-0.5">
              <Star className="size-3" /> {repo.stars.toLocaleString(getAccountLocale().locale)}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <GitFork className="size-3" /> {repo.forks.toLocaleString(getAccountLocale().locale)}
            </span>
            {repo.topics.slice(0, 4).map((topic) => (
              <Badge key={topic} variant="secondary" className="px-1 text-mini">
                {topic}
              </Badge>
            ))}
          </span>
        </Button>
      ))}
    </div>
  );
}
