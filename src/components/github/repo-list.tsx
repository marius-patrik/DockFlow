import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Archive, CircleDot, GitFork, Lock, Search, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Github } from '@/components/AnimatedIcon';
import { PanelError } from '@/components/PanelStates';
import { RelativeTime } from '@/components/RelativeTime';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { ctxAttrs } from '@/lib/context-target';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { useAppSearchInputVisible } from '@/lib/use-app-search-input';
import { ImportRepoButton } from './explore';
import { selectClassName } from './shared';
import { CreateRepoButton, StarToggle } from './social';

type SortKey = 'pushed' | 'name' | 'stars' | 'forks' | 'issues';
type VisibilityFilter = 'all' | 'public' | 'private';

/** All accessible repositories with search, sort and filters. */
export function RepoList({
  compact,
  selectedRepo,
  navigate,
}: {
  compact: boolean;
  selectedRepo: string | null;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [query, setQuery] = useState('');
  const appSearchVisible = useAppSearchInputVisible();
  const showSearchInput = compact || appSearchVisible || query.length > 0;
  const [sort, setSort] = useState<SortKey>('pushed');
  const [visibility, setVisibility] = useState<VisibilityFilter>('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [hideForks, setHideForks] = useState(false);
  const [hideArchived, setHideArchived] = useState(false);

  const repos = useQuery(trpc.integrations.githubRepos.queryOptions({}));
  const owners = useMemo(
    () => [...new Set((repos.data?.items ?? []).map((repo) => repo.owner))].sort(),
    [repos.data],
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = (repos.data?.items ?? []).filter((repo) => {
      if (visibility === 'public' && repo.private) return false;
      if (visibility === 'private' && !repo.private) return false;
      if (ownerFilter !== 'all' && repo.owner !== ownerFilter) return false;
      if (hideForks && repo.fork) return false;
      if (hideArchived && repo.archived) return false;
      if (!needle) return true;
      return [repo.fullName, repo.description ?? '', repo.language ?? '', ...repo.topics]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
    return [...filtered].sort((a, b) => {
      switch (sort) {
        case 'name':
          return a.fullName.localeCompare(b.fullName);
        case 'stars':
          return b.stars - a.stars;
        case 'forks':
          return b.forks - a.forks;
        case 'issues':
          return b.openIssues - a.openIssues;
        default:
          return (b.pushedAt ?? '').localeCompare(a.pushedAt ?? '');
      }
    });
  }, [repos.data, query, sort, visibility, ownerFilter, hideForks, hideArchived]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className={cn('grid gap-1.5', compact ? 'px-2 pt-2' : 'px-3 pt-3')}>
        <div className="flex items-center gap-1.5">
          {showSearchInput ? (
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('repository.searchRepositories')}
                className="h-7 pl-7 text-xs"
              />
            </div>
          ) : null}
          <CreateRepoButton navigate={navigate} />
          {!compact ? <ImportRepoButton navigate={navigate} /> : null}
        </div>
        {!compact ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label={t('repository.sortRepositories')}
              className={selectClassName}
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
            >
              <option value="pushed">{t('repository.sortPushed')}</option>
              <option value="name">{t('repository.sortName')}</option>
              <option value="stars">{t('repository.sortStars')}</option>
              <option value="forks">{t('repository.sortForks')}</option>
              <option value="issues">{t('repository.sortIssues')}</option>
            </select>
            <select
              aria-label={t('repository.visibility')}
              className={selectClassName}
              value={visibility}
              onChange={(event) => setVisibility(event.target.value as VisibilityFilter)}
            >
              <option value="all">{t('repository.allVisibility')}</option>
              <option value="public">{t('repository.public')}</option>
              <option value="private">{t('repository.private')}</option>
            </select>
            <select
              aria-label={t('repository.owner')}
              className={selectClassName}
              value={ownerFilter}
              onChange={(event) => setOwnerFilter(event.target.value)}
            >
              <option value="all">{t('repository.allOwners')}</option>
              {owners.map((owner) => (
                <option key={owner} value={owner}>
                  {owner}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={hideForks}
                onChange={(event) => setHideForks(event.target.checked)}
              />
              {t('repository.hideForks')}
            </label>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={hideArchived}
                onChange={(event) => setHideArchived(event.target.checked)}
              />
              {t('repository.hideArchived')}
            </label>
            <span className="ml-auto text-xs text-muted-foreground">
              {repos.data
                ? t('repository.repositoryCount', {
                    visible: visible.length,
                    total: repos.data.total,
                  })
                : ''}
            </span>
          </div>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 p-1.5">
          {repos.isPending ? (
            <>
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </>
          ) : repos.isError ? (
            <PanelError title={t('repository.couldNotLoadRepositories')} error={repos.error} />
          ) : visible.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">
              {t('repository.noRepositoriesMatch', { total: repos.data?.total ?? 0 })}
            </p>
          ) : (
            visible.map((repo) => {
              const active = selectedRepo === repo.fullName;
              return (
                <div key={repo.id} className="flex min-w-0 items-start">
                  <Button
                    variant="secondary"
                    size="default"
                    type="button"
                    {...ctxAttrs('github-repo', {
                      'full-name': repo.fullName,
                      label: repo.fullName,
                    })}
                    data-highlight-active={active || undefined}
                    onClick={() => navigate({ kind: 'repo', repo: repo.fullName, tab: 'overview' })}
                    className={cn(
                      'min-w-0 flex-1 rounded-md px-2 text-left hover:bg-accent',
                      compact ? 'py-1' : 'py-2',
                      active && 'bg-accent text-accent-foreground',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {repo.private ? (
                        <Lock className="size-3.5 shrink-0 text-muted-foreground" />
                      ) : repo.fork ? (
                        <GitFork className="size-3.5 shrink-0 text-muted-foreground" />
                      ) : repo.archived ? (
                        <Archive className="size-3.5 shrink-0 text-muted-foreground" />
                      ) : (
                        <Github className="size-3.5 shrink-0 text-muted-foreground" />
                      )}
                      <span
                        className={cn(
                          'min-w-0 truncate font-medium',
                          compact ? 'text-sm' : 'text-sm',
                        )}
                      >
                        {repo.fullName}
                      </span>
                      {repo.private ? (
                        <Badge variant="outline" className="shrink-0 px-1 text-mini">
                          {t('repository.privateBadge')}
                        </Badge>
                      ) : null}
                      {repo.archived ? (
                        <Badge variant="secondary" className="shrink-0 px-1 text-mini">
                          {t('repository.archivedBadge')}
                        </Badge>
                      ) : null}
                      {!compact ? (
                        <RelativeTime
                          value={repo.pushedAt}
                          className="ml-auto shrink-0 text-caption text-muted-foreground"
                        />
                      ) : null}
                    </span>
                    {!compact && repo.description ? (
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {repo.description}
                      </span>
                    ) : null}
                    {!compact ? (
                      <span className="mt-1 flex flex-wrap items-center gap-3 text-caption text-muted-foreground">
                        {repo.language ? <span>{repo.language}</span> : null}
                        <span className="inline-flex items-center gap-0.5">
                          <Star className="size-3" /> {repo.stars}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <GitFork className="size-3" /> {repo.forks}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <CircleDot className="size-3" /> {repo.openIssues}
                        </span>
                      </span>
                    ) : null}
                  </Button>
                  {!compact ? <StarToggle fullName={repo.fullName} /> : null}
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
