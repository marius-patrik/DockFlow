/** Part 2 of 2 — split from ../search-notifications.tsx; entry re-exports all parts. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { BellOff, Bookmark, BookmarkCheck, Check, CircleDot, GitPullRequest } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import type { GitHubRoute } from '@/lib/github-route';
import {
  filterNotifications,
  groupNotifications,
  type NotificationGroupBy,
  parseSavedNotificationIds,
} from '@/lib/github-search';
import { useTRPC } from '@/lib/trpc';
import {
  githubErrorToast,
  relativeTime,
  selectClassName,
  splitRepo,
  ToggleChips,
  useInvalidateGitHub,
} from '../shared';
import type { NotificationFilter } from './part-01';
import { BUCKET_KEYS, reasonLabel, SAVED_NOTIFICATIONS_KEY } from './part-01';

export function Notifications({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [filter, setFilter] = useState<NotificationFilter>('unread');
  const [search, setSearch] = useState('');
  const [groupBy, setGroupBy] = useState<NotificationGroupBy>('repo');
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      return parseSavedNotificationIds(localStorage.getItem(SAVED_NOTIFICATIONS_KEY));
    } catch {
      return [];
    }
  });
  const [settingsRepo, setSettingsRepo] = useState('');

  const notifications = useQuery({
    ...trpc.integrations.githubNotifications.queryOptions({
      all: filter !== 'unread',
      participating: filter === 'participating',
      perPage: 100,
    }),
    refetchInterval: 60_000,
  });

  const onDone = () => {
    invalidate();
    void notifications.refetch();
  };
  const markRead = useMutation(
    trpc.integrations.githubMarkNotificationRead.mutationOptions({ onSuccess: onDone }),
  );
  const markAllRead = useMutation(
    trpc.integrations.githubMarkAllNotificationsRead.mutationOptions({
      onSuccess: () => {
        onDone();
        toast.add({ title: t('repository.inbox.allMarkedRead') });
      },
      onError: githubErrorToast(t('repository.inbox.couldNotMarkAllRead')),
    }),
  );
  const markDone = useMutation(
    trpc.integrations.githubMarkNotificationDone.mutationOptions({
      onSuccess: () => {
        onDone();
        toast.add({ title: t('repository.inbox.doneToast') });
      },
      onError: githubErrorToast(t('repository.inbox.couldNotMarkDone')),
    }),
  );
  const unsubscribe = useMutation(
    trpc.integrations.githubDeleteNotificationSubscription.mutationOptions({
      onSuccess: () => {
        onDone();
        toast.add({ title: t('repository.inbox.unsubscribed') });
      },
      onError: githubErrorToast(t('repository.inbox.couldNotUnsubscribe')),
    }),
  );

  const items = useMemo(() => {
    const all = notifications.data?.items ?? [];
    const scoped = filter === 'saved' ? all.filter((item) => savedIds.includes(item.id)) : all;
    return filterNotifications(scoped, search);
  }, [notifications.data, filter, savedIds, search]);
  const groups = useMemo(() => groupNotifications(items, groupBy), [items, groupBy]);
  const repos = useMemo(
    () => [...new Set((notifications.data?.items ?? []).map((item) => item.repoFullName))],
    [notifications.data],
  );

  useEffect(() => {
    if (!settingsRepo && repos[0]) setSettingsRepo(repos[0]);
  }, [repos, settingsRepo]);

  const toggleSaved = (id: string) => {
    const next = savedIds.includes(id)
      ? savedIds.filter((savedId) => savedId !== id)
      : [id, ...savedIds].slice(0, 500);
    setSavedIds(next);
    try {
      localStorage.setItem(SAVED_NOTIFICATIONS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="grid gap-2 border-b p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">{t('repository.notifications')}</h2>
          <ToggleChips
            ariaLabel={t('repository.inbox.filterAria')}
            value={filter}
            options={[
              ['unread', t('repository.inbox.unread')],
              ['all', t('repository.inbox.all')],
              ['participating', t('repository.inbox.participating')],
              ['saved', t('repository.inbox.savedCount', { count: savedIds.length })],
            ]}
            onChange={setFilter}
          />
          <select
            aria-label={t('repository.inbox.groupAria')}
            className={selectClassName}
            value={groupBy}
            onChange={(event) => setGroupBy(event.target.value as NotificationGroupBy)}
          >
            <option value="repo">{t('repository.inbox.groupRepo')}</option>
            <option value="date">{t('repository.inbox.groupDate')}</option>
            <option value="none">{t('repository.inbox.groupNone')}</option>
          </select>
          <Button
            size="sm"
            variant="outline"
            className="ml-auto h-7"
            disabled={markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            {t('repository.inbox.markAllRead')}
          </Button>
        </div>
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('repository.inbox.searchPlaceholder')}
          aria-label={t('repository.inbox.searchAria')}
        />
        {repos.length ? (
          <RepoWatchSettings repos={repos} value={settingsRepo} onChange={setSettingsRepo} />
        ) : null}
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {notifications.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : notifications.isError ? (
            <PanelError title={t('repository.inbox.couldNotLoad')} error={notifications.error} />
          ) : items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {search
                ? t('repository.inbox.noMatch')
                : filter === 'saved'
                  ? t('repository.inbox.noSaved')
                  : filter === 'unread'
                    ? t('repository.inbox.allCaughtUp')
                    : t('repository.inbox.none')}
            </p>
          ) : (
            groups.map((group) => (
              <div key={group.label || 'all'} className="grid gap-0.5">
                {group.label ? (
                  <p className="px-2 pt-2 pb-1 text-xs font-semibold text-muted-foreground">
                    {BUCKET_KEYS[group.label] ? t(BUCKET_KEYS[group.label] as string) : group.label}
                  </p>
                ) : null}
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      'group flex min-w-0 items-start gap-2 rounded-md px-2 py-2 hover:bg-accent',
                      item.unread && 'bg-accent/50',
                    )}
                  >
                    <Button
                      variant="plain"
                      size="none"
                      type="button"
                      className="flex min-w-0 flex-1 items-start gap-2 text-left"
                      onClick={() => {
                        if (item.unread) markRead.mutate({ threadId: item.id });
                        navigate(notificationRoute(item));
                      }}
                    >
                      {item.subjectType === 'PullRequest' ? (
                        <GitPullRequest className="mt-0.5 size-4 shrink-0 text-(--terminal-magenta)" />
                      ) : (
                        <CircleDot className="mt-0.5 size-4 shrink-0 text-success" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block truncate text-sm',
                            item.unread ? 'font-semibold' : 'font-medium',
                          )}
                        >
                          {item.subjectTitle}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {item.repoFullName} · {reasonLabel(t, item.reason)} ·{' '}
                          {relativeTime(item.updatedAt)}
                        </span>
                      </span>
                      {item.unread ? (
                        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-info" />
                      ) : null}
                    </Button>
                    <span className="flex shrink-0 gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 text-xs"
                        onClick={() => toggleSaved(item.id)}
                      >
                        {savedIds.includes(item.id) ? (
                          <BookmarkCheck className="size-3.5" />
                        ) : (
                          <Bookmark className="size-3.5" />
                        )}
                        {savedIds.includes(item.id)
                          ? t('repository.inbox.saved')
                          : t('repository.inbox.save')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 text-xs"
                        disabled={markDone.isPending}
                        onClick={() => markDone.mutate({ threadId: item.id })}
                      >
                        <Check className="size-3.5" /> {t('repository.inbox.done')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 text-xs"
                        disabled={unsubscribe.isPending}
                        onClick={() => unsubscribe.mutate({ threadId: item.id })}
                      >
                        <BellOff className="size-3.5" /> {t('repository.inbox.unsubscribe')}
                      </Button>
                    </span>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

export function RepoWatchSettings({
  repos,
  value,
  onChange,
}: {
  repos: string[];
  value: string;
  onChange: (repo: string) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(value);
  const subscription = useQuery({
    ...trpc.integrations.githubRepoSubscription.queryOptions({ owner, repo }),
    enabled: Boolean(owner && repo),
  });
  const setSubscription = useMutation(
    trpc.integrations.githubSetRepoSubscription.mutationOptions({
      onSuccess: () => {
        invalidate();
        void subscription.refetch();
        toast.add({ title: t('repository.inbox.levelUpdated') });
      },
      onError: githubErrorToast(t('repository.inbox.couldNotUpdateLevel')),
    }),
  );
  const level = subscription.data?.ignored
    ? 'ignored'
    : subscription.data?.subscribed
      ? 'watching'
      : 'participating';
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-medium text-muted-foreground">{t('repository.inbox.watchLevel')}</span>
      <select
        aria-label={t('repository.inbox.watchRepoAria')}
        className={selectClassName}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {repos.map((fullName) => (
          <option key={fullName} value={fullName}>
            {fullName}
          </option>
        ))}
      </select>
      <ToggleChips
        ariaLabel={t('repository.inbox.watchLevel')}
        value={level}
        options={[
          ['watching', t('repository.inbox.watching')],
          ['participating', t('repository.inbox.participating')],
          ['ignored', t('repository.inbox.ignored')],
        ]}
        onChange={(next) =>
          setSubscription.mutate({
            owner,
            repo,
            subscribed: next === 'watching',
            ignored: next === 'ignored',
          })
        }
      />
      {subscription.data ? (
        <Badge variant="outline" className="text-mini">
          {t(`repository.inbox.${level}Badge`)}
        </Badge>
      ) : null}
    </div>
  );
}

export function notificationRoute(item: {
  subjectType: string;
  subjectUrl: string | null;
  repoFullName: string;
}): GitHubRoute {
  const number = Number(item.subjectUrl?.split('/').pop());
  if (Number.isInteger(number) && number > 0) {
    if (item.subjectType === 'PullRequest')
      return { kind: 'pull', repo: item.repoFullName, number };
    if (item.subjectType === 'Issue') return { kind: 'issue', repo: item.repoFullName, number };
    if (item.subjectType === 'Discussion')
      return { kind: 'discussion', repo: item.repoFullName, number };
  }
  return { kind: 'repo', repo: item.repoFullName, tab: 'overview' };
}
