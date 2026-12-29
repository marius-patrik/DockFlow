import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import {
  altTextAudit,
  announce,
  contrastPresets,
  keyboardNavStops,
} from '@/lib/illustrator/accessibility';
import {
  collate,
  formatMeasurement,
  formatNumber,
  hyphenate,
  languageMetadata,
  lookupTerm,
  missingTranslations,
  normalizeLocale,
  parseMeasurement,
  punctuationSpacing,
  shortcutDisplay,
  smartQuotes,
  spellCheck,
  TERM_CATALOGUE,
  type VectorLocale,
} from '@/lib/illustrator/i18n';
import type { VectorDocument, VectorNode } from '@/lib/illustrator/model';
import {
  exportPreferences,
  importPreferences,
  normalizePreferencesStrict,
  PREFERENCE_CATALOGUE,
  type PreferenceField,
  preferenceDiff,
  resetPreferences,
  searchPreferences,
  VECTOR_PREFERENCES_EVENT,
  VECTOR_WORKSPACE_STORAGE_KEY,
} from '@/lib/illustrator/preferences';
import {
  announcementText,
  type CustomWorkspace,
  controlPanelContents,
  DEFAULT_SHORTCUTS,
  defaultVectorPreferences,
  deleteCustomWorkspace,
  exportShortcutSet,
  findShortcutConflicts,
  importShortcutSet,
  propertiesSectionsFor,
  rebindShortcut,
  saveCustomWorkspace,
  type VectorPreferences,
  WORKSPACE_PRESETS,
  type WorkspacePreset,
} from '@/lib/illustrator/workspace';
import { Num, panelHeading, panelSection, Sel } from './panel-controls';

const STORAGE_KEY = VECTOR_WORKSPACE_STORAGE_KEY;

interface StoredState {
  presetId: string;
  custom: CustomWorkspace[];
  shortcuts: Record<string, string>;
  preferences: VectorPreferences;
  toolbarColumns: 1 | 2;
  toolsMode: 'basic' | 'advanced';
}

function loadState(): StoredState {
  const fallback: StoredState = {
    presetId: 'essentials',
    custom: [],
    shortcuts: DEFAULT_SHORTCUTS,
    preferences: defaultVectorPreferences(),
    toolbarColumns: 1,
    toolsMode: 'basic',
  };
  try {
    const raw = readScopedMirror(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    return {
      ...fallback,
      ...parsed,
      preferences: normalizePreferencesStrict(parsed.preferences),
    };
  } catch {
    return fallback;
  }
}

/**
 * Workspace sidebar (slice 9, parity §23/§24): workspace presets +
 * custom workspaces, tools panel columns/basic-advanced, keyboard
 * shortcuts dialog data (rebind + conflicts + set export/import),
 * preferences, contextual Properties/Control contents, and the
 * screen-reader announcement readout. State persists in localStorage
 * (panel prefs, consistent with other panels) and applies live to
 * the sidebar tab order via onPreset.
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
  const { i18n } = useTranslation();
  const [state, setState] = useState<StoredState>(loadState);
  const [customName, setCustomName] = useState('My workspace');
  const [shortcutCommand, setShortcutCommand] = useState('tool.selection');
  const [shortcutKey, setShortcutKey] = useState('v');
  const [prefQuery, setPrefQuery] = useState('');
  const [docLocale, setDocLocale] = useState<VectorLocale>(() => normalizeLocale(i18n.language));
  const [langText, setLangText] = useState('"barva" 50% 12,5 mm');
  const conflicts = findShortcutConflicts(state.shortcuts);
  const selected = selection[0] ?? null;

  useEffect(() => {
    try {
      writeScopedMirror(STORAGE_KEY, JSON.stringify(state));
      window.dispatchEvent(new Event(VECTOR_PREFERENCES_EVENT));
    } catch {
      // Storage full/blocked: workspace state stays session-local.
    }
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

  const prefs = state.preferences;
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
          <input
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
          <input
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
          <input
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
          <input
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
          {hyphenate('dokumentace', docLocale)} · Sorted:{' '}
          {collate(['žlutá', 'červená', 'modrá'], docLocale).join(', ')}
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
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => onCommit(e.target.checked)}
        />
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
      <input
        className="w-32 rounded border bg-transparent px-1 py-0.5"
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onCommit(e.target.value)}
      />
    </label>
  );
}
