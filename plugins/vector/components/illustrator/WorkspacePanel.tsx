import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { readSyncedSetting } from '@dockflow/lib/profile-sync/read-synced-setting';
import { ILLUSTRATOR_WORKSPACE_SETTINGS_KEY } from '@dockflow/lib/profile-sync/synced-setting-keys';
import { writeSyncedSetting } from '@dockflow/lib/profile-sync/write-synced-setting';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { altTextAudit } from '../../functions/illustrator/alt-text-audit';
import { announce } from '../../functions/illustrator/announce';
import { announcementText } from '../../functions/illustrator/announcement-text';
import { applyIllustratorProfileLayers } from '../../functions/illustrator/apply-illustrator-profile-layers';
import { collate } from '../../functions/illustrator/collate';
import { contrastPresets } from '../../functions/illustrator/contrast-presets';
import { controlPanelContents } from '../../functions/illustrator/control-panel-contents';
import { deleteCustomWorkspace } from '../../functions/illustrator/delete-custom-workspace';
import { exportIllustratorProfile } from '../../functions/illustrator/export-illustrator-profile';
import { exportPreferences } from '../../functions/illustrator/export-preferences';
import { exportShortcutSet } from '../../functions/illustrator/export-shortcut-set';
import { findShortcutConflicts } from '../../functions/illustrator/find-shortcut-conflicts';
import { formatMeasurement } from '../../functions/illustrator/format-measurement';
import { formatNumber } from '../../functions/illustrator/format-number';
import { hyphenate } from '../../functions/illustrator/hyphenate';
import { TERM_CATALOGUE, type VectorLocale } from '../../functions/illustrator/i18n';
import { illustratorProfileLayerFromSettings } from '../../functions/illustrator/illustrator-profile-layer-from-settings';
import { importPreferences } from '../../functions/illustrator/import-preferences';
import { importShortcutSet } from '../../functions/illustrator/import-shortcut-set';
import { keyboardNavStops } from '../../functions/illustrator/keyboard-nav-stops';
import { languageMetadata } from '../../functions/illustrator/language-metadata';
import { lookupTerm } from '../../functions/illustrator/lookup-term';
import { mergeIllustratorProfileLayers } from '../../functions/illustrator/merge-illustrator-profile-layers';
import { missingTranslations } from '../../functions/illustrator/missing-translations';
import type { VectorDocument, VectorNode } from '../../functions/illustrator/model';
import { moveIllustratorProfileLayer } from '../../functions/illustrator/move-illustrator-profile-layer';
import { normalizeLocale } from '../../functions/illustrator/normalize-locale';
import { parseIllustratorProfile } from '../../functions/illustrator/parse-illustrator-profile';
import { parseMeasurement } from '../../functions/illustrator/parse-measurement';
import { preferenceDiff } from '../../functions/illustrator/preference-diff';
import {
  PREFERENCE_CATALOGUE,
  type PreferenceField,
  VECTOR_PREFERENCES_EVENT,
  VECTOR_WORKSPACE_STORAGE_KEY,
  vectorHyphenation,
} from '../../functions/illustrator/preferences';
import { propertiesSectionsFor } from '../../functions/illustrator/properties-sections-for';
import { punctuationSpacing } from '../../functions/illustrator/punctuation-spacing';
import { rebindShortcut } from '../../functions/illustrator/rebind-shortcut';
import { resetPreferences } from '../../functions/illustrator/reset-preferences';
import { saveCustomWorkspace } from '../../functions/illustrator/save-custom-workspace';
import { searchPreferences } from '../../functions/illustrator/search-preferences';
import { shortcutDisplay } from '../../functions/illustrator/shortcut-display';
import { smartQuotes } from '../../functions/illustrator/smart-quotes';
import { spellCheck } from '../../functions/illustrator/spell-check';
import {
  DEFAULT_SHORTCUTS,
  type VectorPreferences,
  WORKSPACE_PRESETS,
  type WorkspacePreset,
} from '../../functions/illustrator/workspace';
import {
  defaultIllustratorWorkspaceSettings,
  parseIllustratorWorkspaceSettings,
} from '../../functions/illustrator/workspace-settings';
import type {
  IllustratorProfileLayer,
  IllustratorProfileLayerScope,
  IllustratorWorkspaceSettings,
} from '../../functions/illustrator/workspace-settings-types';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

const STORAGE_KEY = VECTOR_WORKSPACE_STORAGE_KEY;

type StoredState = IllustratorWorkspaceSettings;

function loadState(): StoredState {
  return (
    readSyncedSetting(
      ILLUSTRATOR_WORKSPACE_SETTINGS_KEY,
      STORAGE_KEY,
      parseIllustratorWorkspaceSettings,
    ) ?? defaultIllustratorWorkspaceSettings()
  );
}

/**
 * Workspace sidebar (slice 9, parity §23/§24): workspace presets +
 * custom workspaces, tools panel columns/basic-advanced, keyboard
 * shortcuts dialog data (rebind + conflicts + set export/import),
 * preferences, contextual Properties/Control contents, and the
 * screen-reader announcement readout. State syncs per account
 * (Postgres settings record + local mirror) and applies live to
 * the sidebar tab order via onPreset. Named profile layers stack
 * in the same synced record (save by scope, enable/reorder/apply
 * in merge order) and the whole record exports/imports as a
 * versioned JSON profile file.
 */
export function WorkspacePanel({
  doc,
  selection,
  onStatus,
  onPreset,
}: {
  doc: VectorDocument;
  selection: VectorNode[];
  onStatus: (status: string) => void;
  onPreset: (preset: WorkspacePreset) => void;
}) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<StoredState>(loadState);
  const [customName, setCustomName] = useState('My workspace');
  const [layerName, setLayerName] = useState('');
  const [layerScope, setLayerScope] = useState<IllustratorProfileLayerScope>('all');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [shortcutCommand, setShortcutCommand] = useState('tool.selection');
  const [shortcutKey, setShortcutKey] = useState('v');
  const [prefQuery, setPrefQuery] = useState('');
  const [docLocale, setDocLocale] = useState<VectorLocale>(() => normalizeLocale(i18n.language));
  const [langText, setLangText] = useState('"barva" 50% 12,5 mm');
  const conflicts = findShortcutConflicts(state.shortcuts);
  const selected = selection[0] ?? null;

  useEffect(() => {
    writeSyncedSetting(ILLUSTRATOR_WORKSPACE_SETTINGS_KEY, STORAGE_KEY, state);
    window.dispatchEvent(new Event(VECTOR_PREFERENCES_EVENT));
  }, [state]);

  const applyPreset = (preset: WorkspacePreset) => {
    setState((s) => ({
      ...s,
      presetId: preset.id,
      toolbarColumns: preset.toolbarColumns,
      toolsMode: preset.tools,
    }));
    onPreset(preset);
    onStatus(`Workspace: ${preset.label}`);
  };

  /** Adopt merged settings live, including the sidebar tab order. */
  const adoptSettings = (next: StoredState) => {
    setState(next);
    const preset =
      next.custom.find((workspace) => workspace.id === next.presetId) ??
      WORKSPACE_PRESETS.find((workspace) => workspace.id === next.presetId);
    if (preset) onPreset(preset);
  };

  const saveLayer = () => {
    const name =
      layerName.trim() ||
      `${t('vectorProfile.defaultLayerName')} ${state.profileLayers.length + 1}`;
    const layer = illustratorProfileLayerFromSettings(state, name, layerScope, state.profileLayers);
    setState((s) => ({ ...s, profileLayers: [...s.profileLayers, layer] }));
    setLayerName('');
    onStatus(t('vectorProfile.saved', { name: layer.name }));
  };

  const applyStack = () => {
    adoptSettings(applyIllustratorProfileLayers(state));
    onStatus(
      t('vectorProfile.appliedStack', {
        count: state.profileLayers.filter((layer) => layer.enabled).length,
      }),
    );
  };

  const applyLayer = (layer: IllustratorProfileLayer) => {
    adoptSettings(applyIllustratorProfileLayers(state, [{ ...layer, enabled: true }]));
    onStatus(t('vectorProfile.appliedLayer', { name: layer.name }));
  };

  const exportProfile = () => {
    const blob = new Blob([exportIllustratorProfile(state, t('vectorProfile.title'))], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dockflow-illustrator-profile.json';
    link.click();
    URL.revokeObjectURL(url);
    onStatus(t('vectorProfile.exported'));
  };

  const importProfile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const imported = parseIllustratorProfile(await file.text());
      if (!imported) {
        onStatus(t('vectorProfile.importFailed'));
        return;
      }
      if (importMode === 'replace') {
        adoptSettings(imported.settings);
      } else {
        setState((s) => ({
          ...s,
          profileLayers: mergeIllustratorProfileLayers(
            s.profileLayers,
            imported.settings.profileLayers,
          ),
        }));
      }
      onStatus(t('vectorProfile.imported', { name: imported.name }));
    };
    input.click();
  };

  const prefs = state.preferences;
  const hyphenationSample = vectorHyphenation(prefs, {
    hyphenate: true,
    language: docLocale,
  });
  const hyphenationLocale = (['en', 'cs', 'sk'] as const).includes(
    hyphenationSample.language.slice(0, 2) as VectorLocale,
  )
    ? (hyphenationSample.language.slice(0, 2) as VectorLocale)
    : docLocale;
  const setPref = (section: keyof VectorPreferences, key: string, value: unknown) =>
    setState((s) => ({
      ...s,
      preferences: {
        ...s.preferences,
        [section]: { ...(s.preferences[section] as object), [key]: value },
      },
    }));

  return (
    <div>
      <section className={panelSection}>
        <h3 className={panelHeading}>Workspaces</h3>
        <div className="flex flex-wrap gap-1">
          {WORKSPACE_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              size="sm"
              variant={state.presetId === preset.id ? 'default' : 'outline'}
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </Button>
          ))}
          {state.custom.map((workspace) => (
            <span key={workspace.id} className="flex items-center gap-1">
              <Button size="sm" variant="outline" onClick={() => applyPreset(workspace)}>
                {workspace.label}
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={`Delete ${workspace.label}`}
                className="text-xs"
                onClick={() =>
                  setState((s) => ({ ...s, custom: deleteCustomWorkspace(s.custom, workspace.id) }))
                }
              >
                ✕
              </Button>
            </span>
          ))}
        </div>
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Custom name</span>
          <Input
            className="w-32 rounded border bg-transparent px-1 py-0.5"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            onClick={() => {
              const base =
                WORKSPACE_PRESETS.find((w) => w.id === state.presetId) ?? WORKSPACE_PRESETS[0];
              setState((s) => ({
                ...s,
                custom: saveCustomWorkspace(s.custom, base, customName, s.shortcuts, []),
              }));
              onStatus(`Saved workspace ${customName}`);
            }}
          >
            Save workspace
          </Button>
          <Button size="sm" variant="outline" onClick={() => applyPreset(WORKSPACE_PRESETS[0])}>
            Reset workspace
          </Button>
        </div>
        <Sel
          label="Tools panel"
          value={String(state.toolbarColumns)}
          options={[
            ['1', 'Single column'],
            ['2', 'Double column'],
          ]}
          onCommit={(v) => setState((s) => ({ ...s, toolbarColumns: Number(v) as 1 | 2 }))}
        />
        <Sel
          label="Toolbar"
          value={state.toolsMode}
          options={[
            ['basic', 'Basic toolbar'],
            ['advanced', 'Advanced toolbar (all tools)'],
          ]}
          onCommit={(v) => setState((s) => ({ ...s, toolsMode: v }))}
        />
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>{t('vectorProfile.title')}</h3>
        <p className="text-xs text-muted-foreground">{t('vectorProfile.hint')}</p>
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">{t('vectorProfile.name')}</span>
          <Input
            className="w-32 rounded border bg-transparent px-1 py-0.5"
            value={layerName}
            placeholder={t('vectorProfile.namePlaceholder')}
            onChange={(e) => setLayerName(e.target.value)}
          />
        </label>
        <Sel
          label={t('vectorProfile.scope')}
          value={layerScope}
          options={[
            ['all', t('vectorProfile.scopeAll')],
            ['preferences', t('vectorProfile.scopePreferences')],
            ['shortcuts', t('vectorProfile.scopeShortcuts')],
            ['workspace', t('vectorProfile.scopeWorkspace')],
          ]}
          onCommit={(v) => setLayerScope(v)}
        />
        <div className="flex flex-wrap gap-1">
          <Button size="sm" onClick={saveLayer}>
            {t('vectorProfile.saveLayer')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!state.profileLayers.some((layer) => layer.enabled)}
            onClick={applyStack}
          >
            {t('vectorProfile.applyStack')}
          </Button>
          <Button size="sm" variant="outline" onClick={exportProfile}>
            {t('vectorProfile.exportProfile')}
          </Button>
          <Button size="sm" variant="outline" onClick={importProfile}>
            {t('vectorProfile.importProfile')}
          </Button>
        </div>
        <Sel
          label={t('vectorProfile.importMode')}
          value={importMode}
          options={[
            ['merge', t('vectorProfile.importMerge')],
            ['replace', t('vectorProfile.importReplace')],
          ]}
          onCommit={(v) => setImportMode(v)}
        />
        {state.profileLayers.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('vectorProfile.empty')}</p>
        ) : (
          state.profileLayers.map((layer, index) => (
            <div key={layer.id} className="flex min-w-0 items-center gap-1 text-xs">
              <Checkbox
                checked={layer.enabled}
                aria-label={t('vectorProfile.enabledLabel', { name: layer.name })}
                onCheckedChange={(e) =>
                  setState((s) => ({
                    ...s,
                    profileLayers: s.profileLayers.map((entry) =>
                      entry.id === layer.id ? { ...entry, enabled: e } : entry,
                    ),
                  }))
                }
              />
              <span className="min-w-0 flex-1 truncate">
                {index + 1}. {layer.name}
                <span className="text-muted-foreground">
                  {' · '}
                  {Object.keys(layer.settings)
                    .map((field) => t(`vectorProfile.field.${field}`))
                    .join(', ')}
                </span>
              </span>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={t('vectorProfile.moveUp', { name: layer.name })}
                className="text-xs"
                disabled={index === 0}
                onClick={() =>
                  setState((s) => ({
                    ...s,
                    profileLayers: moveIllustratorProfileLayer(s.profileLayers, layer.id, -1),
                  }))
                }
              >
                ↑
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={t('vectorProfile.moveDown', { name: layer.name })}
                className="text-xs"
                disabled={index === state.profileLayers.length - 1}
                onClick={() =>
                  setState((s) => ({
                    ...s,
                    profileLayers: moveIllustratorProfileLayer(s.profileLayers, layer.id, 1),
                  }))
                }
              >
                ↓
              </Button>
              <Button size="sm" variant="outline" onClick={() => applyLayer(layer)}>
                {t('vectorProfile.applyLayer')}
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={t('vectorProfile.deleteLayer', { name: layer.name })}
                className="text-xs"
                onClick={() =>
                  setState((s) => ({
                    ...s,
                    profileLayers: s.profileLayers.filter((entry) => entry.id !== layer.id),
                  }))
                }
              >
                ✕
              </Button>
            </div>
          ))
        )}
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Keyboard shortcuts</h3>
        <Sel
          label="Command"
          value={shortcutCommand}
          options={Object.keys(DEFAULT_SHORTCUTS).map(
            (command) => [command, command] as [string, string],
          )}
          onCommit={(v) => {
            setShortcutCommand(v);
            setShortcutKey(state.shortcuts[v] ?? '');
          }}
        />
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Key</span>
          <Input
            className="w-32 rounded border bg-transparent px-1 py-0.5"
            value={shortcutKey}
            onChange={(e) => setShortcutKey(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            onClick={() => {
              const result = rebindShortcut(state.shortcuts, shortcutCommand, shortcutKey);
              setState((s) => ({ ...s, shortcuts: result.shortcuts }));
              onStatus(
                result.conflicts.length
                  ? `Conflict: ${result.conflicts.map((c) => `${c.key} → ${c.commands.join(', ')}`).join('; ')}`
                  : `Rebound ${shortcutCommand} to ${shortcutKey}`,
              );
            }}
          >
            Rebind
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(exportShortcutSet(state.shortcuts));
              onStatus('Shortcut set copied');
            }}
          >
            Export set
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                const shortcuts = importShortcutSet(await navigator.clipboard.readText());
                setState((s) => ({ ...s, shortcuts }));
                onStatus('Shortcut set imported');
              } catch {
                onStatus('Clipboard does not hold a shortcut set');
              }
            }}
          >
            Import set
          </Button>
        </div>
        {conflicts.map((conflict) => (
          <p key={conflict.key} className="text-xs text-destructive">
            {conflict.key}: {conflict.commands.join(', ')}
          </p>
        ))}
        <p className="text-xs text-muted-foreground">
          {Object.entries(state.shortcuts)
            .slice(0, 14)
            .map(([command, key]) => `${command.replace('tool.', '')} ${key.toUpperCase()}`)
            .join(' · ')}
        </p>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Preferences</h3>
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Search preferences</span>
          <Input
            className="w-32 rounded border bg-transparent px-1 py-0.5"
            value={prefQuery}
            onChange={(e) => setPrefQuery(e.target.value)}
            placeholder="smart guides…"
            aria-label="smart guides"
          />
        </label>
        <p className="text-xs text-muted-foreground">
          {preferenceDiff(prefs).length} changed from defaults
        </p>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setState((s) => ({ ...s, preferences: resetPreferences(s.preferences) }));
              onStatus('Preferences reset to defaults');
            }}
          >
            Reset all
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(exportPreferences(prefs));
              onStatus('Preferences copied');
            }}
          >
            Export
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                const preferences = importPreferences(await navigator.clipboard.readText());
                setState((s) => ({ ...s, preferences }));
                onStatus('Preferences imported');
              } catch {
                onStatus('Clipboard does not hold preferences');
              }
            }}
          >
            Import
          </Button>
        </div>
        {PREFERENCE_CATALOGUE.map((section) => {
          const visible = prefQuery
            ? section.fields.filter((f) =>
                searchPreferences(prefQuery).some(
                  (m) => m.section === f.section && m.key === f.key,
                ),
              )
            : section.fields;
          if (!visible.length) return null;
          return (
            <div key={section.id} className="space-y-1">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-medium">{section.label}</h4>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="text-xs text-muted-foreground"
                  onClick={() =>
                    setState((s) => ({
                      ...s,
                      preferences: resetPreferences(s.preferences, section.id),
                    }))
                  }
                >
                  Reset
                </Button>
              </div>
              {visible.map((field) => (
                <PreferenceControl
                  key={field.key}
                  field={field}
                  value={
                    (prefs[field.section as keyof VectorPreferences] as Record<string, unknown>)[
                      field.key
                    ]
                  }
                  onCommit={(v) => setPref(field.section as keyof VectorPreferences, field.key, v)}
                />
              ))}
            </div>
          );
        })}
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Properties &amp; control</h3>
        <p className="text-xs text-muted-foreground">
          Properties: {propertiesSectionsFor(selected).join(', ')}
        </p>
        <p className="text-xs text-muted-foreground">
          Control: {controlPanelContents('select', selection.length).join(', ')}
        </p>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {selected
            ? announcementText({ type: 'selection', name: selected.name, kind: selected.kind })
            : announcementText({ type: 'artboard', name: doc.artboards[0]?.name ?? 'Artboard 1' })}
        </p>
      </section>
      <section className={panelSection}>
        <h3 className={panelHeading}>Accessibility</h3>
        {(() => {
          const audit = altTextAudit(doc);
          const stops = keyboardNavStops(doc);
          return (
            <>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                Alt-text audit: {audit.withAlt} with alt text, {audit.decorative} decorative,{' '}
                {audit.missing} missing alt text
              </p>
              {audit.findings.slice(0, 8).map((finding) => (
                <p key={`${finding.id}-${finding.code}`} className="text-xs">
                  {finding.severity === 'error' ? 'Error' : 'Warning'}: {finding.message}
                </p>
              ))}
              <p className="text-xs text-muted-foreground">Keyboard tab order ({stops.length})</p>
              <div className="flex flex-wrap gap-1">
                {stops.slice(0, 24).map((stop) => (
                  <Button
                    key={stop.id}
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onStatus(
                        announce({
                          type: 'selection',
                          name: stop.name,
                          kind: stop.kind,
                          position: stop.position,
                          total: stop.total,
                        }),
                      )
                    }
                  >
                    {stop.position}. {stop.name}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Contrast presets</p>
              {contrastPresets().map((preset) => (
                <p key={preset.id} className="text-xs">
                  <span style={{ color: preset.selection }}>■</span> {preset.label}:{' '}
                  {preset.onLight}:1 light, {preset.onDark}:1 dark
                  {preset.passes ? '' : ' (below 3:1)'}
                </p>
              ))}
            </>
          );
        })()}
      </section>
      <section className={panelSection}>
        <h3 className={panelHeading}>Language</h3>
        <Sel
          label="Document language"
          value={docLocale}
          options={[
            ['en', 'English'],
            ['cs', 'Čeština'],
            ['sk', 'Slovenčina'],
          ]}
          onCommit={(v) => setDocLocale(v as VectorLocale)}
        />
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Sample text</span>
          <Input
            className="w-40 rounded border bg-transparent px-1 py-0.5"
            value={langText}
            onChange={(e) => setLangText(e.target.value)}
          />
        </label>
        <p className="text-xs">{punctuationSpacing(smartQuotes(langText, docLocale), docLocale)}</p>
        <p className="text-xs text-muted-foreground">
          {formatNumber(1234.5, docLocale)} · {formatMeasurement(72, 'mm', docLocale)} · parsed{' '}
          {parseMeasurement('12,5 mm')?.points.toFixed(1) ?? '—'} pt
        </p>
        <p className="text-xs text-muted-foreground">
          {TERM_CATALOGUE.slice(0, 6)
            .map((term) => lookupTerm(term.id, docLocale).text)
            .join(' · ')}
        </p>
        <p className="text-xs text-muted-foreground">
          Spell: {spellCheck(langText, docLocale).length} findings · Hyphenation:{' '}
          {hyphenationSample.hyphenate
            ? hyphenate('dokumentace', hyphenationLocale)
            : 'dokumentace'}{' '}
          · Sorted: {collate(['žlutá', 'červená', 'modrá'], docLocale).join(', ')}
        </p>
        <p className="text-xs text-muted-foreground">
          Shortcut Ctrl+Z shows as {shortcutDisplay('Ctrl+Z', docLocale)} · PDF/SVG lang{' '}
          {languageMetadata(docLocale).pdfLang} · Missing translations:{' '}
          {missingTranslations().length}
        </p>
      </section>
    </div>
  );
}

function PreferenceControl({
  field,
  value,
  onCommit,
}: {
  field: PreferenceField;
  value: unknown;
  onCommit: (v: unknown) => void;
}) {
  if (field.kind === 'boolean') {
    return (
      <label className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{field.label}</span>
        <Checkbox checked={value === true} onCheckedChange={(e) => onCommit(e)} />
      </label>
    );
  }
  if (field.kind === 'number') {
    return (
      <Num
        label={field.label}
        value={typeof value === 'number' ? value : 0}
        step={field.step}
        min={field.min}
        max={field.max}
        onCommit={onCommit}
      />
    );
  }
  if (field.kind === 'select' && field.options) {
    return (
      <Sel label={field.label} value={String(value)} options={field.options} onCommit={onCommit} />
    );
  }
  if (field.kind === 'color') {
    return (
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{field.label}</span>
        <ColorPicker
          compact
          value={typeof value === 'string' ? value : '#000000'}
          onChange={(value) => onCommit(value)}
        />
      </div>
    );
  }
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{field.label}</span>
      <Input
        className="w-32 rounded border bg-transparent px-1 py-0.5"
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onCommit(e.target.value)}
      />
    </label>
  );
}
