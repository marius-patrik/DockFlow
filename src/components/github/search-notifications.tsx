import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  BellOff,
  Bookmark,
  BookmarkCheck,
  Check,
  CircleDot,
  GitCommitHorizontal,
  GitPullRequest,
  MessagesSquare,
  Search,
  Star,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelError } from '@/components/PanelStates';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import type { GitHubRoute } from '@/lib/github-route';
import {
  filterNotifications,
  GITHUB_SEARCH_TYPES,
  type GitHubSearchType,
  groupNotifications,
  type NotificationGroupBy,
  parseSavedNotificationIds,
  parseSavedSearches,
  qualifiersForType,
  type SavedGitHubSearch,
  upsertSavedSearch,
} from '@/lib/github-search';
import { formatCount } from '@/lib/number-format/format-count';
import { useTRPC } from '@/lib/trpc';
import {
  githubErrorToast,
  LabelChips,
  relativeTime,
  selectClassName,
  splitRepo,
  ToggleChips,
  useInvalidateGitHub,
} from './shared';

/**
 * Global search + notifications inbox (parity slice 9,
 * docs/parity/github.md §11-12). Everything routes in-app; saved
 * searches and saved notifications persist in localStorage (GitHub's
 * API has no saved-search / saved-thread endpoint — thread done,
 * unsubscribe and repository watch levels are real API calls).
 */

const SAVED_SEARCHES_KEY = 'dockflow:github-saved-searches';
const SAVED_NOTIFICATIONS_KEY = 'dockflow:github-saved-notifications';

function loadSavedSearches(): SavedGitHubSearch[] {
  try {
    return parseSavedSearches(localStorage.getItem(SAVED_SEARCHES_KEY));
  } catch {
    return [];
  }
}

type SearchSort = 'best-match' | 'updated' | 'created' | 'stars' | 'forks' | 'comments';

type Translate = ReturnType<typeof useTranslation>['t'];

const SEARCH_TYPE_KEYS: Record<GitHubSearchType, string> = {
  code: 'repository.globalSearch.typeCode',
  repositories: 'repository.globalSearch.typeRepositories',
  issues: 'repository.globalSearch.typeIssues',
  pulls: 'repository.globalSearch.typePulls',
  users: 'repository.globalSearch.typeUsers',
  orgs: 'repository.globalSearch.typeOrgs',
  commits: 'repository.globalSearch.typeCommits',
  discussions: 'repository.globalSearch.typeDiscussions',
};

const QUALIFIER_KEYS: Record<string, string> = {
  'repo:owner/name': 'repository.globalSearch.qualifierRepo',
  'org:name': 'repository.globalSearch.qualifierOrg',
  'user:name': 'repository.globalSearch.qualifierUser',
  'language:TypeScript': 'repository.globalSearch.qualifierLanguage',
  'path:src/': 'repository.globalSearch.qualifierPath',
  'filename:package.json': 'repository.globalSearch.qualifierFilename',
  'extension:ts': 'repository.globalSearch.qualifierExtension',
  'stars:>100': 'repository.globalSearch.qualifierStars',
  'forks:>=10': 'repository.globalSearch.qualifierForks',
  'topic:react': 'repository.globalSearch.qualifierTopic',
  'is:open / is:closed / is:merged / is:draft': 'repository.globalSearch.qualifierState',
  'label:bug': 'repository.globalSearch.qualifierLabel',
  'author:name': 'repository.globalSearch.qualifierAuthor',
  'assignee:name': 'repository.globalSearch.qualifierAssignee',
  'review-requested:name': 'repository.globalSearch.qualifierReviewRequested',
  'mentions:name': 'repository.globalSearch.qualifierMentions',
  'created:>2026-01-01': 'repository.globalSearch.qualifierCreated',
  'updated:<2026-01-01': 'repository.globalSearch.qualifierUpdated',
  'sort:updated-desc': 'repository.globalSearch.qualifierSort',
  '"exact phrase"': 'repository.globalSearch.qualifierExactPhrase',
  '-qualifier:value': 'repository.globalSearch.qualifierNegate',
};

const BUCKET_KEYS: Record<string, string> = {
  Today: 'repository.inbox.bucketToday',
  Yesterday: 'repository.inbox.bucketYesterday',
  'This week': 'repository.inbox.bucketThisWeek',
  'This month': 'repository.inbox.bucketThisMonth',
  Older: 'repository.inbox.bucketOlder',
};

const REASON_KEYS: Record<string, string> = {
  assign: 'repository.inbox.reasonAssign',
  author: 'repository.inbox.reasonAuthor',
  comment: 'repository.inbox.reasonComment',
  ci_activity: 'repository.inbox.reasonCiActivity',
  invitation: 'repository.inbox.reasonInvitation',
  manual: 'repository.inbox.reasonManual',
  mention: 'repository.inbox.reasonMention',
  review_requested: 'repository.inbox.reasonReviewRequested',
  security_alert: 'repository.inbox.reasonSecurityAlert',
  state_change: 'repository.inbox.reasonStateChange',
  subscribed: 'repository.inbox.reasonSubscribed',
  team_mention: 'repository.inbox.reasonTeamMention',
  approval_requested: 'repository.inbox.reasonApprovalRequested',
};

function reasonLabel(t: Translate, reason: string): string {
  const key = REASON_KEYS[reason];
  return key ? t(key) : reason.replaceAll('_', ' ');
}

export function GlobalSearch({
  initialQuery,
  initialType,
  navigate,
}: {
  initialQuery?: string | undefined;
  initialType?: string | undefined;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [draft, setDraft] = useState(initialQuery ?? '');
  const [query, setQuery] = useState(initialQuery ?? '');
  const [type, setType] = useState<GitHubSearchType>(
    (GITHUB_SEARCH_TYPES as readonly string[]).includes(initialType ?? '')
      ? (initialType as GitHubSearchType)
      : 'repositories',
  );
  const [sort, setSort] = useState<SearchSort>('best-match');
  const [page, setPage] = useState(1);
  const [saved, setSaved] = useState<SavedGitHubSearch[]>(loadSavedSearches);
  const [showHelp, setShowHelp] = useState(false);

  const results = useQuery({
    ...trpc.integrations.githubGlobalSearch.queryOptions({
      query,
      type,
      sort,
      order: 'desc',
      page,
      perPage: 30,
    }),
    enabled: query.trim().length > 0,
  });

  const runSearch = (nextQuery: string, nextType: GitHubSearchType) => {
    setDraft(nextQuery);
    setQuery(nextQuery);
    setType(nextType);
    setPage(1);
  };

  const saveCurrent = () => {
    if (!query.trim()) return;
    const next = upsertSavedSearch(saved, {
      name: t('repository.globalSearch.savedName', {
        type: t(SEARCH_TYPE_KEYS[type]),
        query: query.trim(),
      }),
      type,
      query,
    });
    setSaved(next);
    try {
      localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // storage unavailable; saved list still works for the session
    }
    toast.add({ title: t('repository.globalSearch.savedToast') });
  };

  const removeSaved = (entry: SavedGitHubSearch) => {
    const next = saved.filter((item) => !(item.type === entry.type && item.query === entry.query));
    setSaved(next);
    try {
      localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="grid gap-2 border-b p-3">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            runSearch(draft, type);
          }}
        >
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t('repository.globalSearch.placeholder')}
            aria-label={t('repository.globalSearch.aria')}
          />
          <Button type="submit" size="sm" className="h-9 shrink-0">
            <Search className="size-3.5" /> {t('repository.globalSearch.search')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 shrink-0"
            disabled={!query.trim()}
            onClick={saveCurrent}
          >
            <Bookmark className="size-3.5" /> {t('repository.globalSearch.save')}
          </Button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleChips
            ariaLabel={t('repository.globalSearch.typeAria')}
            value={type}
            options={GITHUB_SEARCH_TYPES.map(
              (value) => [value, t(SEARCH_TYPE_KEYS[value])] as [GitHubSearchType, string],
            )}
            onChange={(value) => runSearch(draft, value)}
          />
          <select
            aria-label={t('repository.globalSearch.sortAria')}
            className={selectClassName}
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as SearchSort);
              setPage(1);
            }}
          >
            <option value="best-match">{t('repository.globalSearch.sortBestMatch')}</option>
            <option value="updated">{t('repository.globalSearch.sortUpdated')}</option>
            <option value="created">{t('repository.globalSearch.sortCreated')}</option>
            <option value="stars">{t('repository.globalSearch.sortStars')}</option>
            <option value="forks">{t('repository.globalSearch.sortForks')}</option>
            <option value="comments">{t('repository.globalSearch.sortComments')}</option>
          </select>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5 text-xs"
            onClick={() => setShowHelp((value) => !value)}
          >
            {showHelp
              ? t('repository.globalSearch.hideSyntaxHelp')
              : t('repository.globalSearch.syntaxHelp')}
          </Button>
        </div>
        {showHelp ? (
          <div className="grid gap-1 rounded-md border p-2 text-xs sm:grid-cols-2">
            {qualifiersForType(type).map((entry) => (
              <button
                key={entry.qualifier}
                type="button"
                className="flex min-w-0 gap-2 rounded px-1 py-0.5 text-left hover:bg-accent"
                onClick={() =>
                  setDraft((value) => `${value} ${entry.qualifier.split(' / ')[0]}`.trim())
                }
              >
                <code className="shrink-0 font-medium">{entry.qualifier}</code>
                <span className="truncate text-muted-foreground">
                  {QUALIFIER_KEYS[entry.qualifier]
                    ? t(QUALIFIER_KEYS[entry.qualifier] as string)
                    : entry.description}
                </span>
              </button>
            ))}
          </div>
        ) : null}
        {saved.length ? (
          <div className="flex flex-wrap gap-1">
            {saved.map((entry) => (
              <span
                key={`${entry.type}:${entry.query}`}
                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
              >
                <button
                  type="button"
                  className="max-w-56 truncate hover:underline"
                  onClick={() => runSearch(entry.query, entry.type)}
                >
                  {entry.name}
                </button>
                <button
                  type="button"
                  aria-label={t('repository.globalSearch.removeSaved', { name: entry.name })}
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => removeSaved(entry)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {!query.trim() ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {t('repository.globalSearch.intro')}
            </p>
          ) : results.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : results.isError ? (
            <PanelError title={t('repository.globalSearch.failed')} error={results.error} />
          ) : results.data.items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {t('repository.globalSearch.noResults', { query })}
            </p>
          ) : (
            <>
              <p className="px-2 py-1 text-xs text-muted-foreground">
                {t('repository.globalSearch.resultsCount', {
                  count: formatCount(results.data.total, i18n.language),
                })}
                {results.data.incomplete ? t('repository.globalSearch.incomplete') : ''}
              </p>
              {results.data.items.map((item) => (
                <SearchResultRow key={item.id} item={item} navigate={navigate} />
              ))}
              <div className="flex items-center gap-2 px-2 py-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((value) => value - 1)}
                >
                  {t('repository.globalSearch.previous')}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {t('repository.globalSearch.page', { page })}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page * 30 >= Math.min(results.data.total, 1000)}
                  onClick={() => setPage((value) => value + 1)}
                >
                  {t('repository.globalSearch.next')}
                </Button>
              </div>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

type SearchItem = {
  kind: string;
  id: string;
  title: string;
  subtitle: string;
  repoFullName?: string;
  path?: string;
  number?: number | undefined;
  login?: string;
  avatarUrl?: string;
  language?: string | null;
  stars?: number;
  fragments?: string[];
  labels?: Array<{ name: string; color: string }> | undefined;
  author?: { login: string; avatarUrl: string } | null | undefined;
  updatedAt?: string;
};

function SearchResultRow({
  item,
  navigate,
}: {
  item: SearchItem;
  navigate: (route: GitHubRoute) => void;
}) {
  const open = () => {
    if (item.kind === 'code' && item.repoFullName && item.path)
      navigate({
        kind: 'file',
        repo: item.repoFullName,
        path: item.path,
        highlight: item.fragments?.[0] ?? item.title,
      });
    else if (item.kind === 'repository' && item.repoFullName)
      navigate({ kind: 'repo', repo: item.repoFullName, tab: 'overview' });
    else if (item.kind === 'issue' && item.repoFullName && item.number)
      navigate({ kind: 'issue', repo: item.repoFullName, number: item.number });
    else if (item.kind === 'pull' && item.repoFullName && item.number)
      navigate({ kind: 'pull', repo: item.repoFullName, number: item.number });
    else if (item.kind === 'discussion' && item.repoFullName && item.number)
      navigate({ kind: 'discussion', repo: item.repoFullName, number: item.number });
    else if (item.kind === 'org' && item.login) navigate({ kind: 'org', org: item.login });
    else if (item.kind === 'user' && item.login) navigate({ kind: 'profile', login: item.login });
    else if (item.kind === 'commit' && item.repoFullName)
      navigate({ kind: 'repo', repo: item.repoFullName, tab: 'commits' });
  };
  return (
    <button
      type="button"
      className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent"
      onClick={open}
    >
      {item.avatarUrl ? (
        <Avatar className="mt-0.5 size-5 rounded-md">
          <AvatarImage src={item.avatarUrl} alt="" />
          <AvatarFallback className="rounded-md text-[9px]">
            {item.title.slice(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
      ) : item.kind === 'pull' ? (
        <GitPullRequest className="mt-0.5 size-4 shrink-0 text-(--terminal-magenta)" />
      ) : item.kind === 'discussion' ? (
        <MessagesSquare className="mt-0.5 size-4 shrink-0 text-info" />
      ) : item.kind === 'commit' ? (
        <GitCommitHorizontal className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      ) : (
        <CircleDot className="mt-0.5 size-4 shrink-0 text-success" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{item.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {item.repoFullName && item.kind !== 'repository' ? `${item.repoFullName} · ` : ''}
          {item.subtitle}
          {item.language ? ` · ${item.language}` : ''}
          {item.author ? ` · @${item.author.login}` : ''}
          {item.updatedAt ? ` · ${relativeTime(item.updatedAt)}` : ''}
        </span>
        {item.labels?.length ? <LabelChips labels={item.labels} /> : null}
        {item.fragments?.map((fragment) => (
          <code
            key={fragment}
            className="mt-1 block overflow-hidden rounded bg-muted px-2 py-1 font-mono text-[11px] whitespace-pre-wrap"
          >
            {fragment.trim().slice(0, 400)}
          </code>
        ))}
      </span>
      {typeof item.stars === 'number' ? (
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
          <Star className="size-3.5" /> {formatCount(item.stars, i18n.language)}
        </span>
      ) : null}
    </button>
  );
}

type NotificationFilter = 'unread' | 'all' | 'participating' | 'saved';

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
                    <button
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
                    </button>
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

function RepoWatchSettings({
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
        <Badge variant="outline" className="text-[10px]">
          {t(`repository.inbox.${level}Badge`)}
        </Badge>
      ) : null}
    </div>
  );
}

function notificationRoute(item: {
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
