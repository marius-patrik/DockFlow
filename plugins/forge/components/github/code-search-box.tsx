import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../functions/github-route';
import { splitRepo } from './split-repo';

/** Code search within the repository (GitHub search API, text matches). */
export function CodeSearchBox({
  fullName,
  navigate,
}: {
  fullName: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { owner, repo } = splitRepo(fullName);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const results = useQuery({
    ...trpc.integrations.githubCodeSearch.queryOptions({ query, owner, repo, perPage: 30 }),
    enabled: query.length > 0,
  });
  return (
    <div className="grid gap-1.5 px-3 pt-2">
      <form
        className="flex items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(draft.trim());
        }}
      >
        <Search className="size-3.5 shrink-0 text-muted-foreground" />
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('repository.homePage.codeSearchPlaceholder')}
          aria-label={t('repository.homePage.codeSearchAria')}
          className="h-7 text-xs"
        />
        <Button size="sm" variant="outline" className="h-7 text-xs" type="submit">
          {t('repository.search')}
        </Button>
      </form>
      {query ? (
        results.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : results.isError ? (
          <PanelError title={t('repository.homePage.codeSearchFailed')} error={results.error} />
        ) : results.data.items.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t('repository.homePage.noCodeMatches', { query })}
          </p>
        ) : (
          <div className="grid gap-0.5">
            <p className="text-caption text-muted-foreground">
              {t(
                results.data.total === 1
                  ? 'repository.homePage.results'
                  : 'repository.homePage.resultsPlural',
                {
                  count: results.data.total,
                },
              )}
              {results.data.incomplete ? ` ${t('repository.homePage.incomplete')}` : ''}
            </p>
            {results.data.items.map((item) => (
              <Button
                variant="ghost"
                size="default"
                key={`${item.repoFullName}:${item.path}:${item.sha}`}
                type="button"
                className="grid gap-0.5 rounded-md px-2 py-1.5 text-start hover:bg-accent"
                onClick={() =>
                  navigate({
                    kind: 'file',
                    repo: item.repoFullName,
                    path: item.path,
                    highlight: item.fragments[0] ?? query,
                  })
                }
              >
                <span className="truncate font-mono text-xs">{item.path}</span>
                {item.fragments.map((fragment) => (
                  <code
                    key={fragment}
                    className="line-clamp-2 whitespace-pre-wrap font-mono text-caption text-muted-foreground"
                  >
                    {fragment.trim()}
                  </code>
                ))}
              </Button>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
