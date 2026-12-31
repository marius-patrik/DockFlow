import { Avatar, AvatarFallback, AvatarImage } from '@dockflow/lib/components/ui/avatar';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import type { GitHubUserRef } from './shared';

export function UserChip({ user, className }: { user: GitHubUserRef | null; className?: string }) {
  const { t } = useTranslation();
  if (!user) return <span className={className}>{t('repository.unknownUser')}</span>;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1', className)}>
      <Avatar className="size-4 rounded-full">
        <AvatarImage src={user.avatarUrl} alt="" />
        <AvatarFallback className="text-(length:calc(var(--text-micro)*8/9))">
          {user.login.slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <span className="truncate font-medium">{user.login}</span>
    </span>
  );
}
