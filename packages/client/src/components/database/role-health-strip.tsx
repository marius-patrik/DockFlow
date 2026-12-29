import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, ShieldCheck, ShieldHalf } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { useTRPC } from '@/lib/trpc';

const WARNING_KEYS = {
  'app-superuser': 'databasePanel.roleWarningAppSuperuser',
  'app-bypass-rls': 'databasePanel.roleWarningAppBypassRls',
  'app-create-role': 'databasePanel.roleWarningAppCreateRole',
  'app-owns-tables': 'databasePanel.roleWarningAppOwnsTables',
  'migrator-missing': 'databasePanel.roleWarningMigratorMissing',
  'migrator-same-as-app': 'databasePanel.roleWarningMigratorSameAsApp',
  'migration-url-unset': 'databasePanel.roleWarningMigrationUrlUnset',
  'migration-url-same-user': 'databasePanel.roleWarningMigrationUrlSameUser',
  'panel-missing': 'databasePanel.roleWarningPanelMissing',
  'panel-privileged': 'databasePanel.roleWarningPanelPrivileged',
} as const;

const STATUS_ICONS = {
  separated: ShieldCheck,
  partial: ShieldHalf,
  unseparated: ShieldAlert,
} as const;

/**
 * One-line migrator/app role-separation readout for the built-in Postgres
 * (.agents/notes/requirements/database.md §5). Visibility is adjustable from the panel
 * View menu (persisted by DatabasePanel); refresh rides the panel Refresh
 * action via query invalidation. Host-access users only — the server
 * refuses others and the strip simply stays hidden.
 */
export function RoleHealthStrip() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const health = useQuery(trpc.db.roleHealth.queryOptions({ connectionId: null }));
  const data = health.data;
  if (!data?.applicable) return null;
  const StatusIcon = STATUS_ICONS[data.status];
  const statusLabel = t(
    data.status === 'separated'
      ? 'databasePanel.roleStatusSeparated'
      : data.status === 'partial'
        ? 'databasePanel.roleStatusPartial'
        : 'databasePanel.roleStatusUnseparated',
  );
  const detail = [
    t('databasePanel.roleCurrent', { role: data.current.name }),
    t('databasePanel.roleMigrator', {
      role: data.migrator.exists ? data.migrator.name : t('databasePanel.roleMissing'),
    }),
    t('databasePanel.rolePanel', {
      role: data.panel.exists ? data.panel.name : t('databasePanel.roleMissing'),
    }),
    t('databasePanel.roleOwnedTables', { owned: data.ownedTables, total: data.totalTables }),
    t('databasePanel.roleRlsEnforcement', {
      mode: data.enforcement.mode,
      state: data.enforcement.enforced
        ? t('databasePanel.roleRlsEnforced')
        : t('databasePanel.roleRlsBypassable', { count: data.enforcement.blockers.length }),
    }),
    ...data.warnings.map((warning) => t(WARNING_KEYS[warning])),
  ].join(' · ');
  return (
    <div className="flex min-w-0 items-center gap-1.5 border-b border-border px-2 py-1 text-xs text-muted-foreground">
      <StatusIcon className="size-3.5 shrink-0" aria-hidden />
      <span className="shrink-0 font-medium text-foreground">
        {t('databasePanel.roleHealthTitle')}: {statusLabel}
      </span>
      <Tip content={detail}>
        <span className="min-w-0 truncate">{detail}</span>
      </Tip>
    </div>
  );
}
