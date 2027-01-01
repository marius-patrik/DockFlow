import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { cn } from 'cn';
import { CircleDot, GitFork, Star } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * The one repository row, shared by the repository list and the
 * Explore / Marketplace discovery lists.
 *
 * Layout root cause this fixes: Button is inline-flex, so stacked
 * name / description / metadata spans laid out side by side in a
 * row, truncating names, floating metadata inline and clipping at
 * the panel edge. The row is a single-column grid instead:
 * every line is min-w-0 inside minmax(0,1fr), name and description
 * truncate on one line, and metadata wraps within the row width.
 */
export function RepositoryRow({
  fullName,
  description,
  language,
  stars,
  forks,
  openIssues,
  topics,
  leading,
  badges,
  trailing,
  active,
  compact,
  onClick,
  contextAttrs,
}: {
  fullName: string;
  description?: string | null;
  language?: string | null;
  stars: number;
  forks: number;
  openIssues?: number;
  topics?: string[];
  leading?: ReactNode;
  badges?: ReactNode;
  trailing?: ReactNode;
  active?: boolean;
  compact?: boolean;
  onClick: () => void;
  contextAttrs?: Record<string, string>;
}) {
  const locale = getAccountLocale().locale;
  const showMeta = !compact;
  return (
    <Button
      variant="row"
      size="none"
      type="button"
      {...contextAttrs}
      data-highlight-active={active || undefined}
      onClick={onClick}
      className={cn(
        'grid w-full min-w-0 grid-cols-[minmax(0,1fr)] items-stretch justify-start gap-0.5 overflow-hidden rounded-md px-2 text-start hover:bg-accent',
        compact ? 'py-1' : 'py-2',
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {leading}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{fullName}</span>
        {badges}
        {trailing}
      </span>
      {showMeta && description ? (
        <span className="block min-w-0 truncate text-xs text-muted-foreground">{description}</span>
      ) : null}
      {showMeta ? (
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-muted-foreground">
          {language ? <span className="max-w-full truncate">{language}</span> : null}
          <span className="inline-flex shrink-0 items-center gap-0.5">
            <Star className="size-3" /> {stars.toLocaleString(locale)}
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5">
            <GitFork className="size-3" /> {forks.toLocaleString(locale)}
          </span>
          {openIssues !== undefined ? (
            <span className="inline-flex shrink-0 items-center gap-0.5">
              <CircleDot className="size-3" /> {openIssues.toLocaleString(locale)}
            </span>
          ) : null}
          {(topics ?? []).slice(0, 4).map((topic) => (
            <Badge
              key={topic}
              variant="secondary"
              className="max-w-full shrink-0 truncate px-1 text-mini"
            >
              {topic}
            </Badge>
          ))}
        </span>
      ) : null}
    </Button>
  );
}
