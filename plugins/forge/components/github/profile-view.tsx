import { MapPin } from '@dockflow/lib/components/AnimatedIcon';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Tip } from '@dockflow/lib/components/Tip';
import { Avatar, AvatarFallback, AvatarImage } from '@dockflow/lib/components/ui/avatar';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@dockflow/lib/components/ui/tabs';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { useTRPC } from '@dockflow/lib/trpc';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, GitFork, Link2, Lock, Star, UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PinnedItemsNote } from './pinned-items-note';
import type { Navigate } from './projects/use-project-detail';
import { relativeTime } from './relative-time';

function RepoRows({
  items,
  navigate,
  empty,
}: {
  items: Array<{
    fullName: string;
    description: string | null;
    language: string | null;
    stars: number;
    forks: number;
    private: boolean;
    pushedAt: string | null;
  }>;
  navigate: Navigate;
  empty: string;
}) {
  const { t } = useTranslation();
  if (!items.length) return <p className="px-3 py-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-0.5 p-2">
      {items.map((repo) => (
        <Button
          variant="ghost"
          size="default"
          key={repo.fullName}
          type="button"
          className="grid min-w-0 gap-0.5 rounded-md px-2 py-1.5 text-start hover:bg-accent"
          onClick={() => navigate({ kind: 'repo', repo: repo.fullName, tab: 'overview' })}
        >
          <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
            <span className="truncate">{repo.fullName}</span>
            {repo.private ? (
              <Badge variant="outline">
                <Lock className="size-3" /> {t('repository.socialPage.private')}
              </Badge>
            ) : null}
          </span>
          {repo.description ? (
            <span className="truncate text-xs text-muted-foreground">{repo.description}</span>
          ) : null}
          <span className="flex gap-3 text-xs text-muted-foreground">
            {repo.language ? <span>{repo.language}</span> : null}
            <span className="inline-flex items-center gap-1">
              <Star className="size-3" /> {repo.stars}
            </span>
            <span className="inline-flex items-center gap-1">
              <GitFork className="size-3" /> {repo.forks}
            </span>
            {repo.pushedAt ? (
              <span>
                {t('repository.socialPage.pushed', { time: relativeTime(repo.pushedAt) })}
              </span>
            ) : null}
          </span>
        </Button>
      ))}
    </div>
  );
}

function UserRows({
  items,
  navigate,
  empty,
}: {
  items: Array<{ login: string; avatarUrl: string } | null>;
  navigate: Navigate;
  empty: string;
}) {
  const users = items.filter((user) => user != null);
  if (!users.length) return <p className="px-3 py-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-0.5 p-2">
      {users.map((user) => (
        <Button
          variant="ghost"
          size="default"
          key={user.login}
          type="button"
          className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent"
          onClick={() => navigate({ kind: 'profile', login: user.login })}
        >
          <Avatar className="size-6 rounded-full">
            <AvatarImage src={user.avatarUrl} alt="" />
            <AvatarFallback className="text-micro">
              {user.login.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="truncate font-medium">{user.login}</span>
        </Button>
      ))}
    </div>
  );
}

/** Profile page: identity, pinned repos, contributions, social lists. */
export function ProfileView({ login, navigate }: { login: string; navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');
  const profile = useQuery(
    trpc.integrations.githubProfile.queryOptions(login ? { login } : undefined),
  );
  const resolved = profile.data?.login ?? login;
  const starred = useQuery({
    ...trpc.integrations.githubStarred.queryOptions({ login: resolved || undefined }),
    enabled: tab === 'starred' && Boolean(resolved),
  });
  const watching = useQuery({
    ...trpc.integrations.githubWatching.queryOptions({}),
    enabled: tab === 'watching',
  });
  const followers = useQuery({
    ...trpc.integrations.githubFollowers.queryOptions({ login: resolved }),
    enabled: tab === 'followers' && Boolean(resolved),
  });
  const following = useQuery({
    ...trpc.integrations.githubFollowing.queryOptions({ login: resolved }),
    enabled: tab === 'following' && Boolean(resolved),
  });
  const rateLimit = useQuery({
    ...trpc.integrations.githubRateLimit.queryOptions(),
    enabled: tab === 'overview' && Boolean(profile.data?.isViewer),
  });
  const setFollowing = useMutation(
    trpc.integrations.githubSetFollowing.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({
          title: t('repository.socialPage.followUpdateFailed'),
          description: error.message,
        }),
    }),
  );

  if (profile.isPending)
    return (
      <div className="grid gap-2 p-3">
        <Skeleton className="h-16 w-16 rounded-full" />
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  if (profile.isError)
    return <PanelError title={t('repository.socialPage.profileFailed')} error={profile.error} />;
  const info = profile.data;
  const maxWeek = Math.max(1, ...(info.contributions?.weeks ?? [1]));

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ScrollArea className="min-h-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          <div className="flex min-w-0 flex-wrap items-start gap-3">
            <Avatar className="size-16 rounded-full">
              <AvatarImage src={info.avatarUrl} alt="" />
              <AvatarFallback>{info.login.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 gap-0.5">
              <h2 className="truncate text-base font-semibold">{info.name ?? info.login}</h2>
              <p className="text-sm text-muted-foreground">@{info.login}</p>
              {info.bio ? <p className="text-sm">{info.bio}</p> : null}
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                {info.company ? (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="size-3.5" /> {info.company}
                  </span>
                ) : null}
                {info.location ? (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5" /> {info.location}
                  </span>
                ) : null}
                {info.blog ? (
                  <span className="inline-flex items-center gap-1">
                    <Link2 className="size-3.5" /> {info.blog}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {t('repository.socialPage.followersCount', { count: info.followers })} ·
                {t('repository.socialPage.followingCount', { count: info.following })} ·
                {t('repository.socialPage.publicRepos', { count: info.publicRepos })} ·
                {t('repository.socialPage.gistsCount', { count: info.publicGists })}
              </p>
            </div>
            {!info.isViewer ? (
              <Button
                size="sm"
                variant={info.viewerIsFollowing ? 'outline' : 'default'}
                className="ms-auto"
                disabled={setFollowing.isPending}
                onClick={() =>
                  setFollowing.mutate({ login: info.login, follow: !info.viewerIsFollowing })
                }
              >
                {info.viewerIsFollowing ? (
                  <>
                    <UserMinus className="size-3.5" /> {t('repository.socialPage.unfollow')}
                  </>
                ) : (
                  <>
                    <UserPlus className="size-3.5" /> {t('repository.socialPage.follow')}
                  </>
                )}
              </Button>
            ) : null}
          </div>

          {info.contributions ? (
            <div className="grid gap-1">
              <p className="text-xs text-muted-foreground">
                {t('repository.socialPage.contributionsYear', { count: info.contributions.total })}
              </p>
              <div className="flex h-10 items-end gap-px" aria-hidden>
                {withContentKeys(info.contributions.weeks, (count) => String(count)).map(
                  ({ key, item: count }) => (
                    <Tip key={key} content={t('repository.socialPage.contributions', { count })}>
                      <div
                        className="min-w-0 flex-1 rounded-sm bg-success/70"
                        style={{ height: `${Math.max(4, (count / maxWeek) * 100)}%` }}
                      />
                    </Tip>
                  ),
                )}
              </div>
            </div>
          ) : null}

          {info.isViewer && rateLimit.data ? (
            <p className="text-xs text-muted-foreground">
              {t('repository.socialPage.rateLimit', {
                coreRemaining: rateLimit.data.core.remaining,
                coreLimit: rateLimit.data.core.limit,
                searchRemaining: rateLimit.data.search.remaining,
                searchLimit: rateLimit.data.search.limit,
                graphqlRemaining: rateLimit.data.graphql.remaining,
                graphqlLimit: rateLimit.data.graphql.limit,
                time: new Date(rateLimit.data.core.resetAt).toLocaleTimeString(
                  getAccountLocale().locale,
                  { timeZone: getAccountLocale().timeZone },
                ),
              })}
            </p>
          ) : null}

          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-fit max-w-full flex-wrap justify-start">
              <TabsTrigger value="overview">{t('repository.socialPage.pinned')}</TabsTrigger>
              <TabsTrigger value="starred">{t('repository.socialPage.starred')}</TabsTrigger>
              {info.isViewer ? (
                <TabsTrigger value="watching">{t('repository.socialPage.watching')}</TabsTrigger>
              ) : null}
              <TabsTrigger value="followers">{t('repository.socialPage.followers')}</TabsTrigger>
              <TabsTrigger value="following">{t('repository.socialPage.following')}</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">
              {info.isViewer ? <PinnedItemsNote login={info.login} /> : null}
              <RepoRows
                items={info.pinned.map((repo) => ({ ...repo, pushedAt: null }))}
                navigate={navigate}
                empty={t('repository.socialPage.noPinned')}
              />
            </TabsContent>
            <TabsContent value="starred">
              {starred.isPending ? (
                <Skeleton className="m-2 h-16" />
              ) : starred.isError ? (
                <PanelError
                  title={t('repository.socialPage.starredFailed')}
                  error={starred.error}
                />
              ) : (
                <RepoRows
                  items={starred.data.items}
                  navigate={navigate}
                  empty={t('repository.socialPage.noStarred')}
                />
              )}
            </TabsContent>
            <TabsContent value="watching">
              {watching.isPending ? (
                <Skeleton className="m-2 h-16" />
              ) : watching.isError ? (
                <PanelError
                  title={t('repository.socialPage.watchingFailed')}
                  error={watching.error}
                />
              ) : (
                <RepoRows
                  items={watching.data.items}
                  navigate={navigate}
                  empty={t('repository.socialPage.noWatching')}
                />
              )}
            </TabsContent>
            <TabsContent value="followers">
              {followers.isPending ? (
                <Skeleton className="m-2 h-16" />
              ) : followers.isError ? (
                <PanelError
                  title={t('repository.socialPage.followersFailed')}
                  error={followers.error}
                />
              ) : (
                <UserRows
                  items={followers.data.items}
                  navigate={navigate}
                  empty={t('repository.socialPage.noFollowers')}
                />
              )}
            </TabsContent>
            <TabsContent value="following">
              {following.isPending ? (
                <Skeleton className="m-2 h-16" />
              ) : following.isError ? (
                <PanelError
                  title={t('repository.socialPage.followingFailed')}
                  error={following.error}
                />
              ) : (
                <UserRows
                  items={following.data.items}
                  navigate={navigate}
                  empty={t('repository.socialPage.noFollowing')}
                />
              )}
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>
    </div>
  );
}
