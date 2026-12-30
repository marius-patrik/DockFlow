import { useTranslation } from 'react-i18next';
import { MarkdownBody } from './markdown-body';
import { relativeTime } from './relative-time';
import type { GitHubUserRef } from './shared';
import { UserChip } from './user-chip';

export function CommentCard({
  author,
  createdAt,
  body,
}: {
  author: GitHubUserRef | null;
  createdAt: string;
  body: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
        <UserChip user={author} />
        <span>{t('repository.commented', { time: relativeTime(createdAt) })}</span>
      </div>
      <div className="px-3 py-2">
        <MarkdownBody text={body} empty={t('repository.emptyComment')} />
      </div>
    </div>
  );
}
