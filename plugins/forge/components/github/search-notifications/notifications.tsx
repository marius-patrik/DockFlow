<<<<<<<< HEAD:plugins/forge/components/github/search-notifications/notifications.tsx
========
/** Part 2 of 2 — split from ../search-notifications.tsx; entry re-exports all parts. */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/search-notifications/part-02.tsx
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { BellOff, Bookmark, BookmarkCheck, Check, CircleDot, GitPullRequest } from 'lucide-react';
import { type KeyboardEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
<<<<<<<< HEAD:plugins/forge/components/github/search-notifications/notifications.tsx
import { PanelError } from '@/components/panel-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { filterNotifications } from '@/lib/filter-notifications';
import type { GitHubRoute } from '@/lib/github-route';
import type { NotificationGroupBy } from '@/lib/github-search';
import { parseInboxPrefs } from '@/lib/github-triage/parse-inbox-prefs';
import { serializeInboxPrefs } from '@/lib/github-triage/serialize-inbox-prefs';
import { INBOX_PREFS_KEY, TRIAGE_CORE_ACTIONS } from '@/lib/github-triage/triage-types';
import { groupNotifications } from '@/lib/group-notifications';
import { parseSavedNotificationIds } from '@/lib/parse-saved-notification-ids';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
import { relativeTime } from '../relative-time';
import { selectClassName } from '../shared';
import { ToggleChips } from '../toggle-chips';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
========
import type { GitHubRoute } from '../../../functions/github-route';
import {
  filterNotifications,
  groupNotifications,
  type NotificationGroupBy,
  parseSavedNotificationIds,
} from '../../../functions/github-search';
import { parseInboxPrefs } from '../../../functions/github-triage/parse-inbox-prefs';
import { serializeInboxPrefs } from '../../../functions/github-triage/serialize-inbox-prefs';
import {
  INBOX_PREFS_KEY,
  TRIAGE_CORE_ACTIONS,
} from '../../../functions/github-triage/triage-types';
import { getForgeHost } from '../../forge-host/get-forge-host';
import {
  githubErrorToast,
  relativeTime,
  selectClassName,
  splitRepo,
  ToggleChips,
  useInvalidateGitHub,
} from '../shared';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/search-notifications/part-02.tsx
import { useTriageList } from '../use-triage-list';
import type { NotificationItem } from './notification-item';
import { notificationRoute } from './notification-route';
import { reasonLabel } from './reason-label';
import { RepoWatchSettings } from './repo-watch-settings';
import {
  BUCKET_KEYS,
  type NotificationFilter,
  SAVED_NOTIFICATIONS_KEY,
} from './search-notifications-types';

function NotificationRow({
  item,
  triageIndex,
  selected,
  saved,
  donePending,
  unsubscribePending,
  onFocus,
  onKeyDown,
  onOpen,
  onToggleSaved,
  onDone,
  onUnsubscribe,
}: {
  item: NotificationItem;
  triageIndex: number;
  selected: boolean;
  saved: boolean;
  donePending: boolean;
  unsubscribePending: boolean;
  onFocus: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onOpen: () => void;
  onToggleSaved: () => void;
  onDone: () => void;
  onUnsubscribe: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      aria-current={selected || undefined}
      data-highlight-active={selected || undefined}
      className={cn(
        'group flex min-w-0 items-start gap-2 rounded-md px-2 py-2 hover:bg-accent',
        item.unread && 'bg-accent/50',
      )}
    >
      <Button
        variant="plain"
        size="none"
        type="button"
        data-triage-row={triageIndex}
        tabIndex={selected ? 0 : -1}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        className="flex min-w-0 flex-1 items-start gap-2 text-left focus-visible:outline-none"
        onClick={onOpen}
      >
        {item.subjectType === 'PullRequest' ? (
          <GitPullRequest className="mt-0.5 size-4 shrink-0 text-(--terminal-magenta)" />
        ) : (
          <CircleDot className="mt-0.5 size-4 shrink-0 text-success" />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn('block truncate text-sm', item.unread ? 'font-semibold' : 'font-medium')}
          >
            {item.subjectTitle}
          </span>
          <span className="text-xs text-muted-foreground">
            {item.repoFullName} · {reasonLabel(t, item.reason)} · {relativeTime(item.updatedAt)}
          </span>
        </span>
        {item.unread ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-info" /> : null}
      </Button>
      <span className="flex shrink-0 gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
        <Button size="sm" variant="ghost" className="h-7 px-1.5 text-xs" onClick={onToggleSaved}>
          {saved ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
          {saved ? t('repository.inbox.saved') : t('repository.inbox.save')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5 text-xs"
          disabled={donePending}
          onClick={onDone}
        >
          <Check className="size-3.5" /> {t('repository.inbox.done')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5 text-xs"
          disabled={unsubscribePending}
          onClick={onUnsubscribe}
        >
          <BellOff className="size-3.5" /> {t('repository.inbox.unsubscribe')}
        </Button>
      </span>
    </div>
  );
}

export function Notifications({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [initialPrefs] = useState(() => {
    try {
      return parseInboxPrefs(readScopedMirror(INBOX_PREFS_KEY));
    } catch {
      return parseInboxPrefs(null);
    }
  });
  const [filter, setFilterState] = useState<NotificationFilter>(initialPrefs.filter);
  const [search, setSearch] = useState('');
  const [groupBy, setGroupByState] = useState<NotificationGroupBy>(initialPrefs.groupBy);
  const persistPrefs = (next: { filter: NotificationFilter; groupBy: NotificationGroupBy }) => {
    try {
      writeScopedMirror(INBOX_PREFS_KEY, serializeInboxPrefs(next));
    } catch {
      // ignore
    }
  };
  const setFilter = (next: NotificationFilter) => {
    setFilterState(next);
    persistPrefs({ filter: next, groupBy });
  };
  const setGroupBy = (next: NotificationGroupBy) => {
    setGroupByState(next);
    persistPrefs({ filter, groupBy: next });
  };
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      return parseSavedNotificationIds(readScopedMirror(SAVED_NOTIFICATIONS_KEY));
    } catch (error) {
      ignoreCaughtError(
        'read saved GitHub notifications',
        error,
        'an unreadable saved-notification list reads as empty',
      );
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
    fireAndForget('refresh GitHub notifications', notifications.refetch());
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
      writeScopedMirror(SAVED_NOTIFICATIONS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const flatItems = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const openItem = useCallback(
    (item: (typeof flatItems)[number]) => {
      if (item.unread) markRead.mutate({ threadId: item.id });
      navigate(notificationRoute(item));
    },
    [markRead, navigate],
  );
  const triage = useTriageList({
    count: flatItems.length,
    supported: [...TRIAGE_CORE_ACTIONS, 'done', 'read', 'save'],
    onAction: (action, index) => {
      const item = flatItems[index];
      if (!item) return;
      if (action === 'open') openItem(item);
      else if (action === 'done') markDone.mutate({ threadId: item.id });
      else if (action === 'read' && item.unread) markRead.mutate({ threadId: item.id });
      else if (action === 'save') toggleSaved(item.id);
    },
  });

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
            className="ms-auto h-7"
            disabled={markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            {t('repository.inbox.markAllRead')}
          </Button>
        </div>
        <p className="text-caption text-muted-foreground">{t('repository.inbox.triageHint')}</p>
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
        <div ref={triage.containerRef} className="grid gap-0.5 p-2">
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
                {group.items.map((item) => {
                  const triageIndex = flatItems.indexOf(item);
                  return (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      triageIndex={triageIndex}
                      selected={triageIndex === triage.index}
                      saved={savedIds.includes(item.id)}
                      donePending={markDone.isPending}
                      unsubscribePending={unsubscribe.isPending}
                      onFocus={() => triage.setIndex(triageIndex)}
                      onKeyDown={triage.onKeyDown}
                      onOpen={() => openItem(item)}
                      onToggleSaved={() => toggleSaved(item.id)}
                      onDone={() => markDone.mutate({ threadId: item.id })}
                      onUnsubscribe={() => unsubscribe.mutate({ threadId: item.id })}
                    />
                  );
                })}
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
<<<<<<<< HEAD:plugins/forge/components/github/search-notifications/notifications.tsx
========

type NotificationItem = {
  id: string;
  unread: boolean;
  reason: string;
  updatedAt: string;
  subjectTitle: string;
  subjectType: string;
  repoFullName: string;
};

function NotificationRow({
  item,
  triageIndex,
  selected,
  saved,
  donePending,
  unsubscribePending,
  onFocus,
  onKeyDown,
  onOpen,
  onToggleSaved,
  onDone,
  onUnsubscribe,
}: {
  item: NotificationItem;
  triageIndex: number;
  selected: boolean;
  saved: boolean;
  donePending: boolean;
  unsubscribePending: boolean;
  onFocus: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onOpen: () => void;
  onToggleSaved: () => void;
  onDone: () => void;
  onUnsubscribe: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      aria-current={selected || undefined}
      data-highlight-active={selected || undefined}
      className={cn(
        'group flex min-w-0 items-start gap-2 rounded-md px-2 py-2 hover:bg-accent',
        item.unread && 'bg-accent/50',
      )}
    >
      <Button
        variant="plain"
        size="none"
        type="button"
        data-triage-row={triageIndex}
        tabIndex={selected ? 0 : -1}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        className="flex min-w-0 flex-1 items-start gap-2 text-start focus-visible:outline-none"
        onClick={onOpen}
      >
        {item.subjectType === 'PullRequest' ? (
          <GitPullRequest className="mt-0.5 size-4 shrink-0 text-(--terminal-magenta)" />
        ) : (
          <CircleDot className="mt-0.5 size-4 shrink-0 text-success" />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn('block truncate text-sm', item.unread ? 'font-semibold' : 'font-medium')}
          >
            {item.subjectTitle}
          </span>
          <span className="text-xs text-muted-foreground">
            {item.repoFullName} · {reasonLabel(t, item.reason)} · {relativeTime(item.updatedAt)}
          </span>
        </span>
        {item.unread ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-info" /> : null}
      </Button>
      <span className="flex shrink-0 gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
        <Button size="sm" variant="ghost" className="h-7 px-1.5 text-xs" onClick={onToggleSaved}>
          {saved ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
          {saved ? t('repository.inbox.saved') : t('repository.inbox.save')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5 text-xs"
          disabled={donePending}
          onClick={onDone}
        >
          <Check className="size-3.5" /> {t('repository.inbox.done')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5 text-xs"
          disabled={unsubscribePending}
          onClick={onUnsubscribe}
        >
          <BellOff className="size-3.5" /> {t('repository.inbox.unsubscribe')}
        </Button>
      </span>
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
  const trpc = getForgeHost().useForgeApi();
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
        fireAndForget('refresh GitHub repository subscription', subscription.refetch());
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
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/search-notifications/part-02.tsx
