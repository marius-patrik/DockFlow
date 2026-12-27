import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { VectorDocument, VectorNode } from '@/lib/illustrator/model';
import {
  announcementText,
  controlPanelContents,
  type CustomWorkspace,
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

const STORAGE_KEY = 'dockflow-vector-workspace-v1';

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
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...fallback, ...(JSON.parse(raw) as Partial<StoredState>) } : fallback;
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
  const [state, setState] = useState<StoredState>(loadState);
  const [customName, setCustomName] = useState('My workspace');
  const [shortcutCommand, setShortcutCommand] = useState('tool.selection');
  const [shortcutKey, setShortcutKey] = useState('v');
  const conflicts = findShortcutConflicts(state.shortcuts);
  const selected = selection[0] ?? null;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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
              <button
                type="button"
                aria-label={`Delete ${workspace.label}`}
                className="text-xs"
                onClick={() =>
                  setState((s) => ({ ...s, custom: deleteCustomWorkspace(s.custom, workspace.id) }))
                }
              >
                ✕
              </button>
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
        <Num
          label="Keyboard increment"
          value={prefs.general.keyboardIncrement}
          step={0.5}
          onCommit={(v) => setPref('general', 'keyboardIncrement', v)}
        />
        <Num
          label="Constrain angle °"
          value={prefs.general.constrainAngle}
          onCommit={(v) => setPref('general', 'constrainAngle', v)}
        />
        <Num
          label="Selection tolerance"
          value={prefs.selectionAnchor.tolerance}
          onCommit={(v) => setPref('selectionAnchor', 'tolerance', v)}
        />
        <Sel
          label="General units"
          value={prefs.units.general}
          options={[
            ['pt', 'Points'],
            ['mm', 'Millimetres'],
            ['cm', 'Centimetres'],
            ['in', 'Inches'],
            ['px', 'Pixels'],
          ]}
          onCommit={(v) => setPref('units', 'general', v)}
        />
        <Sel
          label="UI brightness"
          value={prefs.userInterface.brightness}
          options={[
            ['dark', 'Dark'],
            ['medium-dark', 'Medium dark'],
            ['medium-light', 'Medium light'],
            ['light', 'Light'],
          ]}
          onCommit={(v) => setPref('userInterface', 'brightness', v)}
        />
        <Num
          label="History states"
          value={prefs.performance.historyStates}
          onCommit={(v) => setPref('performance', 'historyStates', v)}
        />
        <Sel
          label="Clipboard format"
          value={prefs.fileHandling.clipboardFormat}
          options={[
            ['svg', 'SVG'],
            ['pdf', 'PDF'],
            ['aicb', 'AICB'],
          ]}
          onCommit={(v) => setPref('fileHandling', 'clipboardFormat', v)}
        />
        <Sel
          label="Black appearance (export)"
          value={prefs.appearanceOfBlack.export}
          options={[
            ['accurate', 'Accurate black'],
            ['rich', 'Rich black'],
          ]}
          onCommit={(v) => setPref('appearanceOfBlack', 'export', v)}
        />
        <label className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">High-contrast UI</span>
          <input
            type="checkbox"
            checked={prefs.accessibility.highContrastUi}
            onChange={(e) => setPref('accessibility', 'highContrastUi', e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Touch workspace</span>
          <input
            type="checkbox"
            checked={prefs.userInterface.touchWorkspace}
            onChange={(e) => setPref('userInterface', 'touchWorkspace', e.target.checked)}
          />
        </label>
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
    </div>
  );
}
