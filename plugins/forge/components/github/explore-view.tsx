import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@dockflow/lib/components/ui/tabs';
import {
  MARKETPLACE_CATEGORIES,
  TRENDING_WINDOWS,
  type TrendingWindow,
  topicSearchQuery,
} from '@dockflow/lib/github-discovery';
import { useTRPC } from '@dockflow/lib/trpc';
import { useQuery } from '@tanstack/react-query';
import { Compass, Search, Tag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Navigate } from './explore';
import { DiscoveryRepoRows } from './explore-discovery-repo-rows';
import { ImportRepoButton } from './import-repo-button';
import { selectClassName } from './shared';

function TrendingTab({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [window, setWindow] = useState<TrendingWindow>('week');
  const [language, setLanguage] = useState('');
  const explore = useQuery(
    trpc.integrations.githubExplore.queryOptions({
      window,
      language: language.trim() || undefined,
      page: 1,
      perPage: 30,
    }),
  );
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
        <ChoiceSelect
          aria-label={t('repository.discovery.trendingWindow')}
          className={selectClassName}
          value={window}
          onValueChange={(event) => setWindow(event as TrendingWindow)}
        >
          {TRENDING_WINDOWS.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </ChoiceSelect>
        <Input
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          placeholder={t('repository.discovery.languageOptional')}
          className="h-7 w-44 text-xs"
        />
        <ImportRepoButton navigate={navigate} />
      </div>
      {explore.isPending ? (
        <Skeleton className="m-3 h-24" />
      ) : explore.isError ? (
        <PanelError title={t('repository.discovery.couldNotLoadExplore')} error={explore.error} />
      ) : (
        <>
          <p className="px-3 text-xs text-muted-foreground">{explore.data.note}</p>
          {explore.data.featuredTopics.length ? (
            <div className="flex flex-wrap gap-1 px-3">
              {explore.data.featuredTopics.map((topic) => (
                <Button
                  variant="ghost"
                  size="default"
                  key={topic.name}
                  type="button"
                  onClick={() =>
                    navigate({
                      kind: 'search',
                      query: topicSearchQuery(topic.name),
                      type: 'repositories',
                    })
                  }
                >
                  <Badge variant="secondary" className="px-1.5 text-mini">
                    <Tag className="size-3" /> {topic.displayName ?? topic.name}
                  </Badge>
                </Button>
              ))}
            </div>
          ) : null}
          <DiscoveryRepoRows
            items={explore.data.items}
            navigate={navigate}
            empty={t('repository.discovery.nothingTrending')}
          />
        </>
      )}
    </div>
  );
}

function TopicsTab({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [query, setQuery] = useState('');
  const topics = useQuery(
    trpc.integrations.githubTopics.queryOptions({ query, page: 1, perPage: 30 }),
  );
  return (
    <div className="grid gap-2">
      <div className="relative px-3 pt-2">
        <Search className="pointer-events-none absolute top-1/2 start-5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('repository.discovery.searchTopics')}
          className="h-7 ps-7 text-xs"
        />
      </div>
      {topics.isPending ? (
        <Skeleton className="m-3 h-24" />
      ) : topics.isError ? (
        <PanelError title={t('repository.discovery.couldNotLoadTopics')} error={topics.error} />
      ) : topics.data.items.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">
          {t('repository.discovery.noTopicsMatch')}
        </p>
      ) : (
        <div className="grid gap-0.5 p-2">
          {topics.data.items.map((topic) => (
            <Button
              variant="ghost"
              size="default"
              key={topic.name}
              type="button"
              onClick={() =>
                navigate({
                  kind: 'search',
                  query: topicSearchQuery(topic.name),
                  type: 'repositories',
                })
              }
              className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] items-stretch justify-start gap-0.5 overflow-hidden rounded-md px-2 py-1.5 text-start hover:bg-accent"
            >
              <span className="flex min-w-0 items-center gap-1.5 truncate text-sm font-medium">
                <Tag className="size-3.5 text-muted-foreground" />
                {topic.displayName ?? topic.name}
                {topic.featured ? (
                  <Badge variant="secondary" className="px-1 text-mini">
                    {t('repository.discovery.featured')}
                  </Badge>
                ) : null}
              </span>
              {topic.shortDescription ? (
                <span className="block min-w-0 truncate text-xs text-muted-foreground">
                  {topic.shortDescription}
                </span>
              ) : null}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function MarketplaceTab({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [category, setCategory] = useState('actions');
  const [query, setQuery] = useState('');
  const marketplace = useQuery(
    trpc.integrations.githubMarketplace.queryOptions({
      category,
      query: query.trim() || undefined,
      page: 1,
      perPage: 30,
    }),
  );
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
        <ChoiceSelect
          aria-label={t('repository.discovery.marketplaceCategory')}
          className={selectClassName}
          value={category}
          onValueChange={(event) => setCategory(event)}
        >
          {MARKETPLACE_CATEGORIES.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </ChoiceSelect>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('repository.discovery.searchListings')}
          className="h-7 w-48 text-xs"
        />
      </div>
      {marketplace.isPending ? (
        <Skeleton className="m-3 h-24" />
      ) : marketplace.isError ? (
        <PanelError
          title={t('repository.discovery.couldNotLoadMarketplace')}
          error={marketplace.error}
        />
      ) : (
        <>
          <p className="px-3 text-xs text-muted-foreground">{marketplace.data.note}</p>
          <DiscoveryRepoRows
            items={marketplace.data.items}
            navigate={navigate}
            empty={t('repository.discovery.noListingsMatch')}
          />
        </>
      )}
    </div>
  );
}

/** Explore: trending, topics browse and Marketplace listings, in-app. */
export function ExploreView({
  section,
  navigate,
}: {
  section?: string | undefined;
  navigate: Navigate;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState(section ?? 'trending');
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-2 py-2">
        <h2 className="flex items-center gap-1.5 px-3 text-sm font-semibold">
          <Compass className="size-4" /> {t('repository.exploreGitHub')}
        </h2>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="ms-3 w-fit">
            <TabsTrigger value="trending">{t('repository.discovery.trending')}</TabsTrigger>
            <TabsTrigger value="topics">{t('repository.discovery.topics')}</TabsTrigger>
            <TabsTrigger value="marketplace">{t('repository.discovery.marketplace')}</TabsTrigger>
          </TabsList>
          <TabsContent value="trending">
            <TrendingTab navigate={navigate} />
          </TabsContent>
          <TabsContent value="topics">
            <TopicsTab navigate={navigate} />
          </TabsContent>
          <TabsContent value="marketplace">
            <MarketplaceTab navigate={navigate} />
          </TabsContent>
        </Tabs>
      </div>
    </ScrollArea>
  );
}
