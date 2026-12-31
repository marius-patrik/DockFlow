import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BlenderSceneDocument } from '../../functions/scene-types';
import {
  activeWorkspace,
  normalizeWorkspaces,
  PIE_MENUS,
  propertiesTabsFor,
  searchMenus,
  statusBar,
  WORKSPACES_CATALOGUE,
} from '../../functions/workspaces';
import type { WorkspacesOperatorInput } from '../../functions/workspaces-operators';

/** Workspaces section (slice 37, §19): workspace tabs, editor areas
 * + regions, properties tabs, preferences, theme, favourites, pie
 * menus, search and status. Edits run server-side through
 * blender.workspacesOperator; a BroadcastChannel announces revision
 * changes so other Dockflow panels on the scene re-sync. */
interface Props {
  document: BlenderSceneDocument;
  onOperator: (input: WorkspacesOperatorInput) => void;
  restoreWorkspaceOnOpen: boolean;
  onRestoreWorkspaceOnOpenChange: (value: boolean) => void;
}

const inputClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

export function WorkspacesProperties({
  document,
  onOperator,
  restoreWorkspaceOnOpen,
  onRestoreWorkspaceOnOpenChange,
}: Props) {
  const { t } = useTranslation();
  const state = useMemo(() => normalizeWorkspaces(structuredClone(document)), [document]);
  const workspace = activeWorkspace(state);
  const [query, setQuery] = useState('');
  const [pie, setPie] = useState('shading');
  const panelId = useRef(`panel-${Math.random().toString(36).slice(2, 10)}`);
  const resolutionScaleId = useId();
  const fontSizeId = useId();
  const status = statusBar(document, state);
  const tabs = propertiesTabsFor(document.objects[0]?.kind);
  const results = searchMenus(query).slice(0, 5);
  const pieMenu = PIE_MENUS[pie];

  useEffect(() => {
    const channel = new BroadcastChannel('dockflow:blender:workspaces');
    channel.postMessage({ panelId: panelId.current, revision: state.revision });
    return () => channel.close();
  }, [state.revision]);

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">
        {t('blenderWorkspaces.title')} · {workspace.name} · {workspace.areas.length}{' '}
        {t('blenderWorkspaces.areas')} · {status.objects} {t('blenderWorkspaces.objects')} ·{' '}
        {status.triangles} {t('blenderWorkspaces.triangles')} ·{' '}
        {status.dirty ? t('blenderWorkspaces.unsaved') : t('blenderWorkspaces.saved')} · rev{' '}
        {status.revision}
      </p>
      <div className="flex flex-wrap gap-1">
        {state.workspaces.map((entry) => (
          <Button
            key={entry.id}
            size="sm"
            variant={entry.id === workspace.id ? 'default' : 'outline'}
            onClick={() => onOperator({ operator: 'activateWorkspace', workspaceId: entry.id })}
          >
            {entry.name}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'addWorkspace' })}
        >
          {t('blenderWorkspaces.add')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'duplicateWorkspace', workspaceId: workspace.id })}
        >
          {t('blenderWorkspaces.duplicate')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'deleteWorkspace', workspaceId: workspace.id })}
        >
          {t('blenderWorkspaces.delete')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'pinScene', workspaceId: workspace.id })}
        >
          {t('blenderWorkspaces.pinScene')}: {workspace.pinScene ? 'on' : 'off'}
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator({ operator: 'undoLayout' })}>
          {t('blenderWorkspaces.undo')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator({ operator: 'redoLayout' })}>
          {t('blenderWorkspaces.redo')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator({ operator: 'markSaved' })}>
          {t('blenderWorkspaces.saveLayout')}
        </Button>
      </div>
      <div className="space-y-1">
        {workspace.areas.map((area) => (
          <div key={area.id} className="flex flex-wrap items-center gap-1">
            <ChoiceSelect
              className="h-8 rounded-md border border-input bg-background px-1 text-xs"
              value={area.type}
              aria-label={t('blenderWorkspaces.editorType')}
              onValueChange={(event) =>
                onOperator({
                  operator: 'setAreaType',
                  workspaceId: workspace.id,
                  areaId: area.id,
                  editorType: event,
                })
              }
            >
              {WORKSPACES_CATALOGUE.editorTypes.map((type) => (
                <option key={type} value={type}>
                  {WORKSPACES_CATALOGUE.editorLabels[type]}
                </option>
              ))}
            </ChoiceSelect>
            <span className="text-xs text-muted-foreground">
              {Math.round(area.width * 100)}×{Math.round(area.height * 100)}%
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator({ operator: 'splitArea', workspaceId: workspace.id, areaId: area.id })
              }
            >
              {t('blenderWorkspaces.split')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator({ operator: 'joinArea', workspaceId: workspace.id, areaId: area.id })
              }
            >
              {t('blenderWorkspaces.join')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator({ operator: 'swapAreas', workspaceId: workspace.id, areaId: area.id })
              }
            >
              {t('blenderWorkspaces.swap')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator({
                  operator: 'duplicateArea',
                  workspaceId: workspace.id,
                  areaId: area.id,
                  panelId: panelId.current,
                })
              }
            >
              {t('blenderWorkspaces.duplicateArea')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onOperator({
                  operator: 'toggleRegion',
                  workspaceId: workspace.id,
                  areaId: area.id,
                  region: 'sidebar',
                })
              }
            >
              {t('blenderWorkspaces.sidebar')}: {area.regions.sidebar.collapsed ? 'off' : 'on'}
            </Button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {tabs.map((tab) => (
          <Button
            key={tab}
            size="sm"
            variant={tab === workspace.propertiesTab ? 'default' : 'outline'}
            onClick={() =>
              onOperator({ operator: 'setPropertiesTab', workspaceId: workspace.id, tab })
            }
          >
            {tab}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label htmlFor={resolutionScaleId} className="text-xs text-muted-foreground">
          {t('blenderWorkspaces.resolutionScale')}
          <NumericInput
            id={resolutionScaleId}
            className={inputClass}
            step={0.25}
            min={0.5}
            max={4}
            value={state.preferences.resolutionScale}
            onChange={(value) =>
              onOperator({ operator: 'updatePreference', key: 'resolutionScale', value })
            }
          />
        </label>
        <label htmlFor={fontSizeId} className="text-xs text-muted-foreground">
          {t('blenderWorkspaces.fontSize')}
          <NumericInput
            id={fontSizeId}
            className={inputClass}
            step={1}
            min={8}
            max={32}
            unit="px"
            value={state.preferences.fontSize}
            onChange={(value) =>
              onOperator({ operator: 'updatePreference', key: 'fontSize', value })
            }
          />
        </label>
        <label className="text-xs text-muted-foreground">
          {t('blenderWorkspaces.theme')}
          <ChoiceSelect
            className={inputClass}
            value={state.theme.name}
            onValueChange={(event) => onOperator({ operator: 'applyThemePreset', name: event })}
          >
            {WORKSPACES_CATALOGUE.themePresets.map((preset) => (
              <option key={preset} value={preset}>
                {preset}
              </option>
            ))}
            {state.theme.name === 'custom' && <option value="custom">custom</option>}
          </ChoiceSelect>
        </label>
        <label className="text-xs text-muted-foreground">
          {t('blenderWorkspaces.pieMenu')}
          <ChoiceSelect className={inputClass} value={pie} onValueChange={(event) => setPie(event)}>
            {WORKSPACES_CATALOGUE.pieMenus.map((id) => (
              <option key={id} value={id}>
                {PIE_MENUS[id]?.label} ({PIE_MENUS[id]?.shortcut})
              </option>
            ))}
          </ChoiceSelect>
        </label>
      </div>
      <div className="flex flex-wrap gap-1">
        {pieMenu?.items.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant="outline"
            onClick={() => onOperator({ operator: 'invokePie', pie, item: item.id })}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant={state.preferences.tooltips ? 'default' : 'outline'}
          onClick={() =>
            onOperator({
              operator: 'updatePreference',
              key: 'tooltips',
              value: !state.preferences.tooltips,
            })
          }
        >
          {t('blenderWorkspaces.tooltips')}
        </Button>
        <Button
          size="sm"
          variant={restoreWorkspaceOnOpen ? 'default' : 'outline'}
          aria-pressed={restoreWorkspaceOnOpen}
          onClick={() => onRestoreWorkspaceOnOpenChange(!restoreWorkspaceOnOpen)}
        >
          {t('blenderWorkspaces.restoreOnOpen')}
        </Button>
        <Button
          size="sm"
          variant={state.preferences.developerExtras ? 'default' : 'outline'}
          onClick={() =>
            onOperator({
              operator: 'updatePreference',
              key: 'developerExtras',
              value: !state.preferences.developerExtras,
            })
          }
        >
          {t('blenderWorkspaces.developerExtras')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'exportTheme', format: 'json' })}
        >
          {t('blenderWorkspaces.exportTheme')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onOperator({
              operator: 'registerPanel',
              panelId: panelId.current,
              editorType: 'viewport3d',
            })
          }
        >
          {t('blenderWorkspaces.syncPanels')} ({status.panelCount})
        </Button>
      </div>
      <label className="block text-xs text-muted-foreground">
        {t('blenderWorkspaces.search')}
        <Input
          className={inputClass}
          value={query}
          placeholder={t('blenderWorkspaces.searchPlaceholder')}
          aria-label={t('blenderWorkspaces.searchPlaceholder')}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {query && (
        <ul className="space-y-1 text-xs text-muted-foreground">
          {results.map((result) => (
            <li key={`${result.kind}-${result.id}`} className="flex items-center gap-1">
              <span>
                {result.kind}: {result.label} {result.shortcut && `[${result.shortcut}]`}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOperator({ operator: 'toggleFavourite', key: result.id })}
              >
                Q ★
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        {t('blenderWorkspaces.favourites')} ({state.favouritesMode}):{' '}
        {(state.quickFavourites[state.favouritesMode] ?? []).join(', ') || '—'} ·{' '}
        {t('blenderWorkspaces.studioLights')}: {state.studioLights.length} · {status.toolHint}
      </p>
    </div>
  );
}
