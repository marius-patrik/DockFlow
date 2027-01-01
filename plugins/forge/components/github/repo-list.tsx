import { Github } from '@dockflow/lib/components/AnimatedIcon';
import { AppSearchInput } from '@dockflow/lib/components/AppSearchInput';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { RelativeTime } from '@dockflow/lib/components/RelativeTime';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { ctxAttrs } from '@dockflow/lib/context-target';
import { useAppSearchInputVisible } from '@dockflow/lib/use-app-search-input';
import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Archive, GitFork, Lock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../functions/github-route';
import { getForgeHost } from '../forge-host/get-forge-host';
import { ImportRepoButton } from './explore';
import { RepositoryRow } from './repository-row';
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
  const trpc = getForgeHost().useForgeApi();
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
            <AppSearchInput
              value={query}
              onValueChange={setQuery}
              placeholder={t('repository.searchRepositories')}
              className="flex-1"
            />
          ) : null}
          <CreateRepoButton navigate={navigate} />
          {!compact ? <ImportRepoButton navigate={navigate} /> : null}
        </div>
        {!compact ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <ChoiceSelect
              aria-label={t('repository.sortRepositories')}
              className={selectClassName}
              value={sort}
              onValueChange={(event) => setSort(event as SortKey)}
            >
              <option value="pushed">{t('repository.sortPushed')}</option>
              <option value="name">{t('repository.sortName')}</option>
              <option value="stars">{t('repository.sortStars')}</option>
              <option value="forks">{t('repository.sortForks')}</option>
              <option value="issues">{t('repository.sortIssues')}</option>
            </ChoiceSelect>
            <ChoiceSelect
              aria-label={t('repository.visibility')}
              className={selectClassName}
              value={visibility}
              onValueChange={(event) => setVisibility(event as VisibilityFilter)}
            >
              <option value="all">{t('repository.allVisibility')}</option>
              <option value="public">{t('repository.public')}</option>
              <option value="private">{t('repository.private')}</option>
            </ChoiceSelect>
            <ChoiceSelect
              aria-label={t('repository.owner')}
              className={selectClassName}
              value={ownerFilter}
              onValueChange={(event) => setOwnerFilter(event)}
            >
              <option value="all">{t('repository.allOwners')}</option>
              {owners.map((owner) => (
                <option key={owner} value={owner}>
                  {owner}
                </option>
              ))}
            </ChoiceSelect>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              <Checkbox checked={hideForks} onCheckedChange={(event) => setHideForks(event)} />
              {t('repository.hideForks')}
            </label>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              <Checkbox
                checked={hideArchived}
                onCheckedChange={(event) => setHideArchived(event)}
              />
              {t('repository.hideArchived')}
            </label>
            <span className="ms-auto text-xs text-muted-foreground">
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
            visible.map((repo) => (
              <div key={repo.id} className="flex min-w-0 items-start">
                <div className="min-w-0 flex-1">
                  <RepositoryRow
                    fullName={repo.fullName}
                    description={repo.description}
                    language={repo.language}
                    stars={repo.stars}
                    forks={repo.forks}
                    openIssues={repo.openIssues}
                    topics={repo.topics}
                    compact={compact}
                    active={selectedRepo === repo.fullName}
                    contextAttrs={ctxAttrs('github-repo', {
                      'full-name': repo.fullName,
                      label: repo.fullName,
                    })}
                    leading={
                      repo.private ? (
                        <Lock className="size-3.5 shrink-0 text-muted-foreground" />
                      ) : repo.fork ? (
                        <GitFork className="size-3.5 shrink-0 text-muted-foreground" />
                      ) : repo.archived ? (
                        <Archive className="size-3.5 shrink-0 text-muted-foreground" />
                      ) : (
                        <Github className="size-3.5 shrink-0 text-muted-foreground" />
                      )
                    }
                    badges={
                      <>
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
                      </>
                    }
                    trailing={
                      !compact ? (
                        <RelativeTime
                          value={repo.pushedAt}
                          className="shrink-0 text-caption text-muted-foreground"
                        />
                      ) : null
                    }
                    onClick={() => navigate({ kind: 'repo', repo: repo.fullName, tab: 'overview' })}
                  />
                </div>
                {!compact ? <StarToggle fullName={repo.fullName} /> : null}
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
