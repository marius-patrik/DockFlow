import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { MapPin } from '@dockflow/lib/components/AnimatedIcon';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Tip } from '@dockflow/lib/components/Tip';
import { Avatar, AvatarFallback, AvatarImage } from '@dockflow/lib/components/ui/avatar';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@dockflow/lib/components/ui/tabs';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  Building2,
  Eye,
  EyeOff,
  GitFork,
  Link2,
  Lock,
  Pencil,
  Plus,
  Star,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../functions/github-route';
import { getForgeHost } from '../forge-host/get-forge-host';
import { PinnedItemsNote } from './explore';
import { relativeTime, splitRepo } from './shared';

export type Navigate = (route: GitHubRoute) => void;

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
  const trpc = getForgeHost().useForgeApi();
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

/** Star / watch / fork buttons for the repository header. */
export function RepoSocialActions({
  fullName,
  navigate,
}: {
  fullName: string;
  navigate: Navigate;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const base = splitRepo(fullName);
  const [forkOpen, setForkOpen] = useState(false);
  const [forkOrg, setForkOrg] = useState('');
  const [forkName, setForkName] = useState('');
  const [defaultBranchOnly, setDefaultBranchOnly] = useState(false);
  const social = useQuery(trpc.integrations.githubRepoSocial.queryOptions(base));
  const invalidate = () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());
  const onError = (title: string) => (error: { message: string }) =>
    toast.add({ title, description: error.message });
  const setStarred = useMutation(
    trpc.integrations.githubSetStarred.mutationOptions({
      onSuccess: invalidate,
      onError: onError(t('repository.socialPage.starUpdateFailed')),
    }),
  );
  const setWatching = useMutation(
    trpc.integrations.githubSetWatching.mutationOptions({
      onSuccess: invalidate,
      onError: onError(t('repository.socialPage.watchUpdateFailed')),
    }),
  );
  const fork = useMutation(
    trpc.integrations.githubForkRepo.mutationOptions({
      onSuccess: (data) => {
        setForkOpen(false);
        invalidate();
        toast.add({ title: t('repository.socialPage.forkedTo', { name: data.fullName }) });
        navigate({ kind: 'repo', repo: data.fullName, tab: 'overview' });
      },
      onError: onError(t('repository.socialPage.forkFailed')),
    }),
  );
  const state = social.data;
  return (
    <>
      <span className="flex items-center gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2"
          disabled={!state || setStarred.isPending}
          aria-pressed={state?.starred}
          onClick={() => state && setStarred.mutate({ ...base, starred: !state.starred })}
        >
          <Star className={cn('size-3.5', state?.starred && 'fill-current text-warning')} />
          {state?.starred ? t('repository.socialPage.starred') : t('repository.socialPage.star')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2"
          disabled={!state || setWatching.isPending}
          aria-pressed={state?.watching}
          onClick={() => state && setWatching.mutate({ ...base, watching: !state.watching })}
        >
          {state?.watching ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          {state?.watching ? t('repository.socialPage.unwatch') : t('repository.socialPage.watch')}
        </Button>
        <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => setForkOpen(true)}>
          <GitFork className="size-3.5" /> {t('repository.socialPage.fork')}
        </Button>
      </span>
      <Dialog open={forkOpen} onOpenChange={setForkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repository.socialPage.forkTitle', { name: fullName })}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Input
              value={forkOrg}
              onChange={(event) => setForkOrg(event.target.value)}
              placeholder={t('repository.socialPage.orgOptional')}
            />
            <Input
              value={forkName}
              onChange={(event) => setForkName(event.target.value)}
              placeholder={t('repository.socialPage.forkNameOptional')}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={defaultBranchOnly}
                onChange={(event) => setDefaultBranchOnly(event.target.checked)}
              />
              {t('repository.socialPage.defaultBranchOnly')}
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForkOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button
              disabled={fork.isPending}
              onClick={() =>
                fork.mutate({
                  ...base,
                  organization: forkOrg.trim() || undefined,
                  name: forkName.trim() || undefined,
                  defaultBranchOnly,
                })
              }
            >
              {t('repository.socialPage.forkRepository')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Topics editor button + dialog for the repository header. */
export function TopicsEditor({ fullName, topics }: { fullName: string; topics: string[] }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const update = useMutation(
    trpc.integrations.githubUpdateTopics.mutationOptions({
      onSuccess: () => {
        setOpen(false);
        fireAndForget(
          'refresh GitHub queries after updating topics',
          queryClient.invalidateQueries(trpc.integrations.pathFilter()),
        );
        toast.add({ title: t('repository.socialPage.topicsUpdated') });
      },
      onError: (error) =>
        toast.add({
          title: t('repository.socialPage.topicsUpdateFailed'),
          description: error.message,
        }),
    }),
  );
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className="h-6 px-1.5 text-xs"
        onClick={() => {
          setDraft(topics.join(', '));
          setOpen(true);
        }}
      >
        <Pencil className="size-3" /> {t('repository.socialPage.topics')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repository.socialPage.topicsFor', { name: fullName })}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="topic-one, topic-two"
            />
            <p className="text-xs text-muted-foreground">{t('repository.socialPage.topicsHint')}</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button
              disabled={update.isPending}
              onClick={() =>
                update.mutate({
                  ...splitRepo(fullName),
                  topics: draft
                    .split(',')
                    .map((topic) => topic.trim())
                    .filter(Boolean),
                })
              }
            >
              {t('repository.socialPage.saveTopics')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Create-repository button + dialog for the repository list. */
export function CreateRepoButton({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [org, setOrg] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [autoInit, setAutoInit] = useState(false);
  const [gitignore, setGitignore] = useState('');
  const [license, setLicense] = useState('');
  const create = useMutation(
    trpc.integrations.githubCreateRepo.mutationOptions({
      onSuccess: (data) => {
        setOpen(false);
        fireAndForget(
          'refresh GitHub queries after creating a repository',
          queryClient.invalidateQueries(trpc.integrations.pathFilter()),
        );
        toast.add({ title: t('repository.socialPage.created', { name: data.fullName }) });
        navigate({ kind: 'repo', repo: data.fullName, tab: 'overview' });
      },
      onError: (error) =>
        toast.add({ title: t('repository.socialPage.createFailed'), description: error.message }),
    }),
  );
  const errors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-create-repo-name',
            label: t('repository.socialPage.repositoryName'),
            value: name,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitCreate = () => {
    setSubmitted(true);
    const first = firstFormErrorFieldId(
      validateRequiredText(
        [
          {
            fieldId: 'github-create-repo-name',
            label: t('repository.socialPage.repositoryName'),
            value: name,
          },
        ],
        t('formFieldRequired'),
      ),
    );
    if (first) return focusFormField(first);
    create.mutate({
      name: name.trim(),
      description,
      private: isPrivate,
      autoInit,
      org: org.trim() || undefined,
      gitignoreTemplate: gitignore.trim() || undefined,
      licenseTemplate: license.trim() || undefined,
    });
  };
  return (
    <>
      <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" /> {t('repository.socialPage.new')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repository.socialPage.createRepository')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <FormErrorSummary errors={errors} />
            <div className="grid gap-1">
              <Label htmlFor="github-create-repo-name" className="text-xs">
                {t('repository.socialPage.repositoryName')}
                <RequiredMark />
              </Label>
              <Input
                id="github-create-repo-name"
                aria-required
                aria-invalid={errors[0] ? true : undefined}
                aria-describedby={errors[0] ? 'github-create-repo-name-error' : undefined}
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && submitCreate()}
                placeholder={t('repository.socialPage.repositoryName')}
              />
              {errors[0] ? (
                <p id="github-create-repo-name-error" className="text-xs text-destructive">
                  {errors[0].message}
                </p>
              ) : null}
            </div>
            <Textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('repository.socialPage.descriptionOptional')}
              rows={2}
            />
            <Input
              value={org}
              onChange={(event) => setOrg(event.target.value)}
              placeholder={t('repository.socialPage.orgOptional')}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={gitignore}
                onChange={(event) => setGitignore(event.target.value)}
                placeholder={t('repository.socialPage.gitignoreTemplate')}
              />
              <Input
                value={license}
                onChange={(event) => setLicense(event.target.value)}
                placeholder={t('repository.socialPage.licenseTemplate')}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(event) => setIsPrivate(event.target.checked)}
              />
              {t('repository.socialPage.privateRepository')}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoInit}
                onChange={(event) => setAutoInit(event.target.checked)}
              />
              {t('repository.socialPage.initReadme')}
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button disabled={create.isPending} onClick={submitCreate}>
              {t('repository.socialPage.createRepository')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Star toggle for repository list rows (state fetched per row). */
export function StarToggle({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const base = splitRepo(fullName);
  const social = useQuery(trpc.integrations.githubRepoSocial.queryOptions(base));
  const setStarred = useMutation(
    trpc.integrations.githubSetStarred.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({
          title: t('repository.socialPage.starUpdateFailed'),
          description: error.message,
        }),
    }),
  );
  const starred = social.data?.starred;
  return (
    <Button
      size="sm"
      variant="ghost"
      className="h-6 shrink-0 px-1"
      disabled={starred === undefined || setStarred.isPending}
      aria-pressed={starred}
      aria-label={
        starred
          ? t('repository.socialPage.unstarAria', { name: fullName })
          : t('repository.socialPage.starAria', { name: fullName })
      }
      onClick={() => starred !== undefined && setStarred.mutate({ ...base, starred: !starred })}
    >
      <Star className={cn('size-3.5', starred && 'fill-current text-warning')} />
    </Button>
  );
}
