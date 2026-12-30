import { Badge } from '@dockflow/lib/components/ui/badge';
import type { VaultHealth } from '@dockflow/plugin-keychain/functions/keychain-guidance/vault-health';
import { useTranslation } from 'react-i18next';

/**
 * Watchtower health strip above the vault list (TODO row 65): one score
 * plus the exact counts behind it, so the next fix is obvious. Computed
 * locally from decrypted payloads; breach counts only appear after the
 * opt-in breach check has run.
 */
export function WatchtowerSummary({ health }: { health: VaultHealth }) {
  const { t } = useTranslation();
  if (health.level === 'empty') return null;
  const issues: string[] = [];
  if (health.breached > 0) issues.push(t('keychain.health.breached', { count: health.breached }));
  if (health.reused > 0) issues.push(t('keychain.health.reused', { count: health.reused }));
  if (health.weak > 0) issues.push(t('keychain.health.weak', { count: health.weak }));
  if (health.withoutTotp > 0)
    issues.push(t('keychain.health.withoutTotp', { count: health.withoutTotp }));
  return (
    <div className="flex items-center gap-2 px-2.5 pt-2 text-xs" role="status">
      <Badge variant={health.level === 'critical' ? 'destructive' : 'secondary'}>
        {t('keychain.health.score', { score: health.score })}
      </Badge>
      <span className="min-w-0 truncate text-muted-foreground">
        {issues.length > 0 ? issues.join(' · ') : t('keychain.health.allGood')}
      </span>
    </div>
  );
}
