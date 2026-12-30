import { ArrowDown, ArrowUp } from '@dockflow/lib/components/AnimatedIcon';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { useTranslation } from 'react-i18next';
import type {
  DormantPluginChoice,
  PluginDiagnosticFact,
  PluginRow,
  PluginUiScope,
} from '@dockflow/lib/plugins/build-plugin-rows';
import { useTranslation } from 'react-i18next';

/**
 * Row/sections rendering for Preferences → Plugins: the load-order
 * list with tri-state enable and reorder controls, excluded-entry
 * diagnostics, and remembered choices for absent folders. State
 * and mutations live in `PluginsSettings`; this renders facts.
 */
export function PluginListSections({
  rows,
  totalRows,
  scope,
  readOnly,
  busy,
  showDiagnostics,
  orphanDiagnostics,
  dormant,
  showDormant,
  onChangeEnabled,
  onMove,
  onClearDormant,
}: {
  rows: PluginRow[];
  totalRows: number;
  scope: PluginUiScope;
  readOnly: boolean;
  busy: boolean;
  showDiagnostics: boolean;
  orphanDiagnostics: PluginDiagnosticFact[];
  dormant: DormantPluginChoice[];
  showDormant: boolean;
  onChangeEnabled: (row: PluginRow, enabled: boolean | null) => void;
  onMove: (row: PluginRow, direction: -1 | 1) => void;
  onClearDormant: (entry: DormantPluginChoice) => void;
}) {
  const { t } = useTranslation();
  const choiceLabel = (choice: boolean | null) =>
    choice === null
      ? t('plugins.inherit', { defaultValue: 'Inherit' })
      : choice
        ? t('plugins.on', { defaultValue: 'On' })
        : t('plugins.off', { defaultValue: 'Off' });

  return (
    <>
      {rows.length > 0 ? (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rows.map((row) => (
            <PluginRowItem
              key={row.catalog.id}
              row={row}
              totalRows={totalRows}
              scope={scope}
              readOnly={readOnly}
              busy={busy}
              showDiagnostics={showDiagnostics}
              onChangeEnabled={onChangeEnabled}
              onMove={onMove}
            />
          ))}
        </ul>
      ) : null}

      {showDiagnostics && orphanDiagnostics.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">
            {t('plugins.orphanDiagnosticsTitle', { defaultValue: 'Excluded entries' })}
          </h3>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {orphanDiagnostics.map((diagnostic) => (
              <li
                key={`${diagnostic.pluginId}-${diagnostic.reason}`}
                className="space-y-1 px-4 py-3"
              >
                <p className="text-sm font-medium">{diagnostic.pluginId}</p>
                <p className="text-xs text-destructive">{diagnostic.reason}</p>
                {diagnostic.paths.length > 0 ? (
                  <p className="truncate text-xs text-muted-foreground">
                    {diagnostic.paths.join(', ')}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {showDormant && dormant.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">
            {t('plugins.dormantTitle', { defaultValue: 'Remembered choices, folder absent' })}
          </h3>
          <p className="text-sm text-muted-foreground">
            {t('plugins.dormantBody', {
              defaultValue:
                'These choices restore exactly when the plugin folder returns. Clear one to forget it.',
            })}
          </p>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {dormant.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{entry.id}</p>
                  <p className="text-xs text-muted-foreground">
                    {choiceLabel(entry.choice)}
                    {entry.placed
                      ? ` · ${t('plugins.dormantPlaced', { defaultValue: 'placed in load order' })}`
                      : ''}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || readOnly}
                  onClick={() => onClearDormant(entry)}
                >
                  {t('plugins.dormantClear', { defaultValue: 'Forget choice' })}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

function PluginRowItem({
  row,
  totalRows,
  scope,
  readOnly,
  busy,
  showDiagnostics,
  onChangeEnabled,
  onMove,
}: {
  row: PluginRow;
  totalRows: number;
  scope: PluginUiScope;
  readOnly: boolean;
  busy: boolean;
  showDiagnostics: boolean;
  onChangeEnabled: (row: PluginRow, enabled: boolean | null) => void;
  onMove: (row: PluginRow, direction: -1 | 1) => void;
}) {
  const { t } = useTranslation();
  const choiceLabel = (choice: boolean | null) =>
    choice === null
      ? t('plugins.inherit', { defaultValue: 'Inherit' })
      : choice
        ? t('plugins.on', { defaultValue: 'On' })
        : t('plugins.off', { defaultValue: 'Off' });
  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-6 shrink-0 text-center text-xs text-muted-foreground tabular-nums">
          {row.loadIndex + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{row.catalog.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {row.catalog.id} · {row.catalog.version} · {row.catalog.path}
          </p>
        </div>
        <Badge variant={row.enabled ? 'default' : 'secondary'}>
          {row.enabled
            ? t('plugins.enabled', { defaultValue: 'Enabled' })
            : t('plugins.disabled', { defaultValue: 'Disabled' })}
          {' · '}
          {t(`plugins.source.${row.enabledSource}`, {
            defaultValue: row.enabledSource,
          })}
        </Badge>
        {row.catalog.hasServerEntry ? (
          <Badge variant={row.catalog.serverRunning ? 'outline' : 'secondary'}>
            {row.catalog.serverRunning
              ? t('plugins.serverRunning', { defaultValue: 'Server running' })
              : t('plugins.serverStopped', { defaultValue: 'Server stopped' })}
          </Badge>
        ) : null}
        {row.diagnostics.length > 0 ? (
          <Badge variant="destructive">
            {t('plugins.diagnosticCount', {
              count: row.diagnostics.length,
              defaultValue: '{{count}} diagnostics',
            })}
          </Badge>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 ps-8">
        <fieldset
          aria-label={t('plugins.enableLabel', {
            title: row.catalog.title,
            scope,
            defaultValue: '{{title}} enable choice ({{scope}})',
          })}
          className="m-0 flex gap-1 border-0 p-0"
          onKeyDown={(event) => {
            if (!event.altKey || readOnly || busy) return;
            if (event.key === 'ArrowUp') {
              event.preventDefault();
              onMove(row, -1);
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              onMove(row, 1);
            }
          }}
        >
          {([null, true, false] as const).map((choice) => (
            <Button
              key={String(choice)}
              size="sm"
              variant={row.choice === choice ? 'default' : 'outline'}
              aria-pressed={row.choice === choice}
              disabled={busy || readOnly}
              onClick={() => onChangeEnabled(row, choice)}
            >
              {choiceLabel(choice)}
            </Button>
          ))}
        </fieldset>
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          disabled={busy || readOnly || row.loadIndex === 0}
          aria-label={t('plugins.moveUp', {
            title: row.catalog.title,
            defaultValue: 'Move {{title}} earlier in load order',
          })}
          onClick={() => onMove(row, -1)}
        >
          <ArrowUp className="size-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          disabled={busy || readOnly || row.loadIndex === totalRows - 1}
          aria-label={t('plugins.moveDown', {
            title: row.catalog.title,
            defaultValue: 'Move {{title}} later in load order',
          })}
          onClick={() => onMove(row, 1)}
        >
          <ArrowDown className="size-4" />
        </Button>
        <span className="text-xs text-muted-foreground">
          {row.catalog.source === 'data'
            ? t('plugins.sourceData', { defaultValue: 'Drop-in (.data)' })
            : t('plugins.sourceInTree', { defaultValue: 'In-tree' })}
          {row.catalog.hasClientEntry
            ? ` · ${t('plugins.clientEntry', { defaultValue: 'client' })}`
            : ''}
          {row.catalog.hasServerEntry
            ? ` · ${t('plugins.serverEntry', { defaultValue: 'server' })}`
            : ''}
        </span>
      </div>
      {row.catalog.inject.length > 0 ||
      row.catalog.provides.length > 0 ||
      row.catalog.permissions.length > 0 ? (
        <p className="ps-8 text-xs text-muted-foreground">
          {row.catalog.provides.length > 0
            ? `${t('plugins.provides', { defaultValue: 'Provides' })}: ${row.catalog.provides.join(', ')}`
            : ''}
          {row.catalog.inject.length > 0
            ? ` ${t('plugins.requires', { defaultValue: 'Requires' })}: ${row.catalog.inject.join(', ')}`
            : ''}
          {row.catalog.permissions.length > 0
            ? ` ${t('plugins.permissions', { defaultValue: 'Permissions' })}: ${row.catalog.permissions.join(', ')}`
            : ''}
        </p>
      ) : null}
      {showDiagnostics && row.diagnostics.length > 0 ? (
        <ul className="space-y-1 ps-8">
          {row.diagnostics.map((diagnostic) => (
            <li
              key={`${diagnostic.reason}-${diagnostic.paths.join(',')}`}
              className="text-xs text-destructive"
            >
              {diagnostic.reason}
              {diagnostic.paths.length > 0 ? ` (${diagnostic.paths.join(', ')})` : ''}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
