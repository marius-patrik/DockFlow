import { Badge } from '@dockflow/lib/components/ui/badge';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';

export function StateBadge({ state, draft }: { state: string; draft?: boolean }) {
  const { t } = useTranslation();
  if (draft) return <Badge variant="secondary">{t('repository.stateDraft')}</Badge>;
  const label =
    state === 'open'
      ? t('repository.stateOpen')
      : state === 'closed'
        ? t('repository.stateClosed')
        : state === 'merged'
          ? t('repository.stateMerged')
          : state;
  return (
    <Badge
      variant="outline"
      className={cn(
        state === 'open' && 'border-success/50 text-success',
        state === 'closed' && 'border-destructive/50 text-destructive',
        state === 'merged' && 'border-(--terminal-magenta)/50 text-(--terminal-magenta)',
      )}
    >
      {label}
    </Badge>
  );
}
