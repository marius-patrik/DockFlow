import { Avatar, AvatarFallback, AvatarImage } from '@dockflow/lib/components/ui/avatar';
import { Button } from '@dockflow/lib/components/ui/button';
import type { GitHubRoute } from '@dockflow/lib/github-route';
import { formatCount } from '@dockflow/lib/number-format/format-count';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';
import { CircleDot, GitCommitHorizontal, GitPullRequest, MessagesSquare, Star } from 'lucide-react';

import { LabelChips } from '../label-chips';
import { relativeTime } from '../relative-time';
import type { SearchItem } from './search-notifications-types';

export function SearchResultRow({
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
    <Button
      variant="ghost"
      size="default"
      type="button"
      className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-start hover:bg-accent"
      onClick={open}
    >
      {item.avatarUrl ? (
        <Avatar className="mt-0.5 size-5 rounded-md">
          <AvatarImage src={item.avatarUrl} alt="" />
          <AvatarFallback className="rounded-md text-micro">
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
            className="mt-1 block overflow-hidden rounded bg-muted px-2 py-1 font-mono text-caption whitespace-pre-wrap"
          >
            {fragment.trim().slice(0, 400)}
          </code>
        ))}
      </span>
      {typeof item.stars === 'number' ? (
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
          <Star className="size-3.5" /> {formatCount(item.stars, getShellHost().language() ?? 'en')}
        </span>
      ) : null}
    </Button>
  );
}
