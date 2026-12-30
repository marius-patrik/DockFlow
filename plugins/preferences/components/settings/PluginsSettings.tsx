import { RefreshCw, RotateCcw } from '@dockflow/lib/components/AnimatedIcon';
import { PanelError, PanelLoading } from '@dockflow/lib/components/PanelStates';
import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import {
  buildPluginRows,
  type PluginRow,
  type PluginStateFact,
  type PluginUiScope,
} from '@dockflow/lib/plugins/build-plugin-rows';
import { reorderPluginOrder } from '@dockflow/lib/plugins/reorder-plugin-order';
import { useSetting } from '@dockflow/lib/settings';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPreferencesHost } from '../preferences-host/get-preferences-host';
import { PluginListSections } from './PluginListSections';

/**
 * Preferences → Plugins (Cordis plan D3, issue #570): every plugin
 * the folder makes available, with install-level defaults and
 * per-account overrides for enable/disable and load order, plus
 * composition/load diagnostics and remembered choices for absent
 * folders. The same `plugins.*` procedures agents use via MCP;
 * install edits are owner/admin work and re-compose the server
 * loader immediately, account edits apply to client entries on
 * reload. View behaviour is configurable in the Plugins settings
 * section (`plugins.*` keys).
 */
export function PluginsSettings() {
  const { t } = useTranslation();
  const trpc = getPreferencesHost().usePreferencesApi();
  const queryClient = useQueryClient();
  const defaultScope = useSetting<string>('plugins.defaultScope');
  const showDiagnostics = useSetting<boolean>('plugins.showDiagnostics') !== false;
  const showDormant = useSetting<boolean>('plugins.showDormantChoices') !== false;
  const confirmInstall = useSetting<boolean>('plugins.confirmInstallChanges') !== false;
  const [scope, setScope] = useState<PluginUiScope>(
    defaultScope === 'install' ? 'install' : 'account',
  );
  const [search, setSearch] = useState('');
  const [accountChanged, setAccountChanged] = useState(false);

  const state = useQuery(trpc.plugins.state.queryOptions());
  const applyResult = (result: PluginStateFact) => {
    queryClient.setQueryData(trpc.plugins.state.queryKey(), result);
  };
  const onError = (error: { message: string }) =>
    toast.add({
      title: t('plugins.changeFailed', { defaultValue: 'Plugin change failed' }),
      description: error.message,
    });
  const setEnabled = useMutation(
    trpc.plugins.setEnabled.mutationOptions({ onSuccess: applyResult, onError }),
  );
  const setOrder = useMutation(
    trpc.plugins.setOrder.mutationOptions({ onSuccess: applyResult, onError }),
  );
  const reset = useMutation(
    trpc.plugins.reset.mutationOptions({ onSuccess: applyResult, onError }),
  );
  const busy = setEnabled.isPending || setOrder.isPending || reset.isPending;

  if (state.isPending) {
    return <PanelLoading label={t('plugins.loading', { defaultValue: 'Loading plugins…' })} />;
  }
  if (state.isError) {
    return (
      <PanelError
        title={t('plugins.loadFailed', { defaultValue: 'Could not load plugins' })}
        error={state.error}
        onRetry={() => void state.refetch()}
      />
    );
  }

  const data = state.data as PluginStateFact;
  const readOnly = scope === 'install' && !data.canEditInstall;
  const { rows, dormant, orphanDiagnostics } = buildPluginRows(data, scope);
  const query = search.trim().toLowerCase();
  const visible = rows.filter(
    (row) =>
      !query ||
      row.catalog.title.toLowerCase().includes(query) ||
      row.catalog.id.includes(query) ||
      row.catalog.permissions.some((permission) => permission.includes(query)) ||
      row.catalog.provides.some((service) => service.includes(query)),
  );

  const confirmIfInstall = async (action: string): Promise<boolean> => {
    if (scope !== 'install' || !confirmInstall) return true;
    return requestConfirm({
      title: t('plugins.confirmInstallTitle', {
        defaultValue: 'Change install plugin defaults?',
      }),
      description: t('plugins.confirmInstallBody', {
        action,
        defaultValue:
          '{{action}} sets the starting plugin state for every account on this install. Accounts with their own override keep it.',
      }),
      actionLabel: t('plugins.confirmInstallAction', { defaultValue: 'Change install defaults' }),
      cancelLabel: t('plugins.cancel', { defaultValue: 'Cancel' }),
    });
  };

  const changeEnabled = async (row: PluginRow, enabled: boolean | null) => {
    const action = t('plugins.actionEnable', {
      title: row.catalog.title,
      defaultValue: 'Changing {{title}}',
    });
    if (!(await confirmIfInstall(action))) return;
    if (scope === 'account') setAccountChanged(true);
    setEnabled.mutate({ scope, pluginId: row.catalog.id, enabled });
  };

  const move = async (row: PluginRow, direction: -1 | 1) => {
    const order = reorderPluginOrder(
      rows.map((entry) => entry.catalog.id),
      data[scope].order,
      row.catalog.id,
      direction,
    );
    if (!order) return;
    const action = t('plugins.actionReorder', {
      title: row.catalog.title,
      defaultValue: 'Reordering {{title}}',
    });
    if (!(await confirmIfInstall(action))) return;
    if (scope === 'account') setAccountChanged(true);
    setOrder.mutate({ scope, order });
  };

  const resetScope = async () => {
    const approved = await requestConfirm({
      title:
        scope === 'install'
          ? t('plugins.resetInstallTitle', { defaultValue: 'Reset install plugin defaults?' })
          : t('plugins.resetAccountTitle', { defaultValue: 'Reset your plugin choices?' }),
      description: t('plugins.resetBody', {
        defaultValue:
          'Every enable override and load-order placement in this scope is cleared. Plugins return to the inherited state.',
      }),
      actionLabel: t('plugins.resetAction', { defaultValue: 'Reset scope' }),
      cancelLabel: t('plugins.cancel', { defaultValue: 'Cancel' }),
      destructive: true,
    });
    if (!approved) return;
    if (scope === 'account') setAccountChanged(true);
    reset.mutate({ scope });
  };

  const clearDormant = async (id: string, placed: boolean, choice: boolean | null) => {
    if (!(await confirmIfInstall(id))) return;
    if (choice !== null) setEnabled.mutate({ scope, pluginId: id, enabled: null });
    if (placed) {
      setOrder.mutate({ scope, order: data[scope].order.filter((entry) => entry !== id) });
    }
  };

  return (
    <div className="box-border w-full min-w-0 max-w-3xl space-y-4 px-6 pt-5 pb-10">
      <div>
        <h2 className="text-base font-medium">{t('plugins.title', { defaultValue: 'Plugins' })}</h2>
        <p className="text-sm text-muted-foreground">
          {t('plugins.description', {
            defaultValue:
              'A plugin is available while its folder is present. Install defaults are the starting state for every account and govern server entries, including .data drop-ins; your account can override enable state and load order for client entries. Editing a drop-in folder reloads it live. Removing a folder keeps its choices for when it returns.',
          })}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <fieldset
          aria-label={t('plugins.scopeLabel', { defaultValue: 'Enable scope' })}
          className="m-0 flex gap-1 border-0 p-0"
        >
          {(['account', 'install'] as const).map((option) => (
            <Button
              key={option}
              size="sm"
              variant={scope === option ? 'default' : 'outline'}
              aria-pressed={scope === option}
              onClick={() => setScope(option)}
            >
              {option === 'account'
                ? t('plugins.scopeAccount', { defaultValue: 'My account' })
                : t('plugins.scopeInstall', { defaultValue: 'Install defaults' })}
            </Button>
          ))}
        </fieldset>
        <div className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          disabled={state.isFetching}
          onClick={() => void state.refetch()}
        >
          <RefreshCw className="size-4" />
          {t('plugins.refresh', { defaultValue: 'Refresh' })}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || readOnly}
          onClick={() => void resetScope()}
        >
          <RotateCcw className="size-4" />
          {t('plugins.resetScope', { defaultValue: 'Reset scope' })}
        </Button>
      </div>

      {readOnly ? (
        <Alert>
          <AlertTitle>
            {t('plugins.installReadOnlyTitle', { defaultValue: 'Install defaults are read-only' })}
          </AlertTitle>
          <AlertDescription>
            {t('plugins.installReadOnlyBody', {
              defaultValue:
                'Owner and admin accounts manage install plugin defaults. Your account overrides still apply on top of them.',
            })}
          </AlertDescription>
        </Alert>
      ) : null}

      {accountChanged ? (
        <Alert>
          <AlertTitle>
            {t('plugins.reloadTitle', { defaultValue: 'Client plugins apply on reload' })}
          </AlertTitle>
          <AlertDescription>
            {t('plugins.reloadBody', {
              defaultValue:
                'Your account choices are saved. Reload the client to load client plugin entries with the new enable state and order.',
            })}
          </AlertDescription>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => location.reload()}>
            {t('plugins.reloadAction', { defaultValue: 'Reload client' })}
          </Button>
        </Alert>
      ) : null}

      <Input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('plugins.search', {
          defaultValue: 'Search plugins, services, permissions…',
        })}
        aria-label={t('plugins.search', {
          defaultValue: 'Search plugins, services, permissions…',
        })}
      />

      {rows.length === 0 ? (
        <div className="space-y-2 py-6">
          <p className="text-sm font-medium">
            {t('plugins.emptyTitle', { defaultValue: 'No plugins are available' })}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('plugins.emptyBody', {
              defaultValue:
                'Add a plugin folder with a manifest.json under .data/plugins (drop-in, no rebuild) or plugins/ (in-tree), then refresh. The folder dictates availability; enable choices layer on top.',
            })}
          </p>
        </div>
      ) : visible.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">
          {t('plugins.noMatches', { defaultValue: 'No plugins match.' })}
        </p>
      ) : null}

      <PluginListSections
        rows={visible}
        totalRows={rows.length}
        scope={scope}
        readOnly={readOnly}
        busy={busy}
        showDiagnostics={showDiagnostics}
        orphanDiagnostics={orphanDiagnostics}
        dormant={dormant}
        showDormant={showDormant}
        onChangeEnabled={(row, enabled) => void changeEnabled(row, enabled)}
        onMove={(row, direction) => void move(row, direction)}
        onClearDormant={(entry) => void clearDormant(entry.id, entry.placed, entry.choice)}
      />
    </div>
  );
}
