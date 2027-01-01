import { describe, expect, mock, test } from 'bun:test';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';
import {
  defaultValues,
  loadLocalSettings,
  mergeWithDefaults,
  saveLocalSettings,
} from '../../../packages/lib/src/settings-values';

// The builders import layout/store modules that touch window at load;
// stub them so the pure action-list logic can be unit-tested.
mock.module('@/lib/layout', () => ({
  PANEL_IDS,
  panelTitle: (id: string) => id,
  openPanel: () => {},
  openFileInEditor: () => {},
  closePanelById: () => {},
  requestClosePanelById: async () => true,
  floatPanelById: () => {},
  maximizePanelById: () => {},
  activatePanelById: () => {},
  closeOtherPanels: () => {},
  closePanelsToRight: () => {},
  closeSavedPanels: () => {},
  keepEditorTabOpen: () => {},
  reopenClosedEditor: () => {},
  togglePinPanelById: () => {},
  resetLayout: () => {},
  saveLayout: () => {},
  toggleSecondaryPanel: () => {},
  toggleSecondarySidebar: () => {},
  clearWindowRule: () => {},
  getWindowsMeta: () => ({ workspaces: [], activeWorkspaceId: 'main' }),
  minimizePanelById: () => {},
  movePanelToWorkspace: () => {},
  pictureInPicturePanelById: () => {},
  removePanelFromScratchpad: () => {},
  sendPanelToScratchpad: () => {},
  setWindowRule: () => {},
  snapPanelById: () => {},
  stackWindowById: () => true,
  toggleAlwaysOnTopById: () => {},
  toggleFloatPanelById: () => {},
  stepLayoutArrangement: () => null,
}));
mock.module('@/store/app-store', () => ({
  registerEditorOpener: () => {},
  activeFilePathFromPanelId: () => null,
  useAppStore: Object.assign(() => null, {
    subscribe: () => () => {},
    getState: () => ({
      previewFile: null,
      pinnedPanelIds: [],
      closedFiles: [],
      readonlyFiles: [],
      activePanelId: null,
      shellLayout: { regions: { statusbar: [] } },
      setSelectedShellInstance: () => {},
      requestExplorerReveal: () => {},
      toggleReadonlyFile: () => 'ok',
    }),
  }),
}));
mock.module('@/components/ShellLayout', () => ({ removeShellElementInstance: () => {} }));
// The settings-values exports delegate to the real implementations:
// bun's mock.module replaces the already-loaded module's exports in
// place, and settings.ts re-exports these from settings-values, so
// stubbing them here would poison every later test file that imports
// settings-values directly (mergeWithDefaults became the identity
// stub suite-wide, breaking reconcile-settings-values in full runs).
// Only the live-settings surface the builders touch is stubbed.
// Delegate to the real canonical settings module for the same
// reason: stubbing getSettingsValues/applySettings here replaced
// the client settings exports in place suite-wide, breaking the
// settings-singleton identity proof in full runs. The mock exists
// only to keep the client shim's shell-host/i18n side effects out.
const realSettings = await import('@dockflow/lib/settings');
mock.module('@/lib/settings', () => ({
  ...realSettings,
  defaultValues,
  mergeWithDefaults,
  loadLocalSettings,
  saveLocalSettings,
}));
mock.module('@/components/ui/toast', () => ({ toast: { add: () => {} } }));

const { buildBuiltinTargetActions } = await import(
  '@/components/context-menu/builtin-target-actions'
);
const { buildClipboardActions } = await import('@/components/context-menu/build-clipboard-actions');
const { buildCustomActions } = await import('@/components/context-menu/custom-actions');
const { buildAppActions } = await import('@/components/context-menu/build-app-actions');
const { buildFindInFilesActions } = await import(
  '@/components/context-menu/build-find-in-files-actions'
);
const { buildLayoutActions } = await import('@/components/context-menu/build-layout-actions');
const { buildViewActions } = await import('@/components/context-menu/build-view-actions');
const { buildShellElementActions } = await import(
  '@/components/context-menu/shell-element-actions'
);
const { buildWindowActions } = await import('@/components/context-menu/window-actions');
const { EMPTY_CONTEXT_MENU_CONFIG } = await import('@/lib/context-menu-config');

import type { ContextTarget } from '@/lib/context-target';

describe('context-menu action builders', () => {
  test('editor tab menu carries close-saved, copy path/relative and reveal', () => {
    const target: ContextTarget = {
      type: 'tab',
      panelId: 'editor:packages/client/src/app.ts',
      payload: {},
      element: null,
    };
    const ids = buildBuiltinTargetActions(target, () => {}).map((action) => action.id);
    expect(ids).toContain('tab.close-saved');
    expect(ids).toContain('tab.copy-path');
    expect(ids).toContain('tab.copy-relative-path');
    expect(ids).toContain('tab.reveal-in-explorer');
  });

  test('non-editor tab menu keeps close-saved but no copy/reveal', () => {
    const target: ContextTarget = { type: 'tab', panelId: 'files', payload: {}, element: null };
    const ids = buildBuiltinTargetActions(target, () => {}).map((action) => action.id);
    expect(
      ids.filter((id) =>
        [
          'tab.close-saved',
          'tab.copy-path',
          'tab.copy-relative-path',
          'tab.reveal-in-explorer',
        ].includes(id),
      ),
    ).toEqual(['tab.close-saved']);
  });

  test('window actions split via the injected splitter', () => {
    const splits: string[] = [];
    const actions = buildWindowActions('files', (direction) => splits.push(direction));
    expect(actions.map((action) => action.id)).toEqual([
      'window.split-right',
      'window.split-below',
      'window.float',
      'window.maximize',
      'window.minimize',
      'window.scratchpad-send',
      'window.scratchpad-remove',
      'window.always-on-top',
      'window.raise',
      'window.lower',
      'window.bring-to-front',
      'window.send-to-back',
      'window.picture-in-picture',
      'window.snap-left-half',
      'window.snap-right-half',
      'window.snap-full',
      'window.rule-float',
      'window.rule-tile',
      'window.rule-clear',
      'window.close',
    ]);
    actions[0]?.onSelect?.();
    actions[1]?.onSelect?.();
    expect(splits).toEqual(['right', 'below']);
  });

  test('clipboard actions carry enablement and dispatch', () => {
    const ran: string[] = [];
    const actions = buildClipboardActions(
      { canCut: false, canCopy: true, canPaste: false, canSelectAll: true },
      (action) => ran.push(action),
    );
    expect(actions.map((action) => [action.id, action.disabled ?? false])).toEqual([
      ['clipboard.cut', true],
      ['clipboard.copy', false],
      ['clipboard.paste', true],
      ['clipboard.select-all', false],
      ['clipboard.history', false],
    ]);
    actions[1]?.onSelect?.();
    expect(ran).toEqual(['copy']);
  });

  test('scoped lists keep their ids', () => {
    const editLayout = { id: 'layout.edit-shell', label: 'Edit shell layout' };
    expect(buildLayoutActions(editLayout).map((action) => action.id)).toEqual([
      'layout.save',
      'layout.undo',
      'layout.redo',
      'layout.reset',
      'layout.edit-shell',
    ]);
    expect(buildViewActions(() => {}).map((action) => action.id)).toContain('view.panels');
    expect(buildAppActions(() => {}).map((action) => action.id)).toEqual([
      'app.palette',
      'app.settings',
    ]);
    expect(buildFindInFilesActions(() => {})[0]?.id).toBe('app.find-in-files');
  });

  test('custom actions filter by target type; shell actions need a shell element', () => {
    const target: ContextTarget = { type: 'file', payload: {}, element: null };
    const config = {
      ...EMPTY_CONTEXT_MENU_CONFIG,
      customActions: [
        { id: 'a', label: 'A', kind: 'command' as const, value: 'x', targets: ['file'] },
        { id: 'b', label: 'B', kind: 'command' as const, value: 'y', targets: ['tab'] },
        { id: 'c', label: 'C', kind: 'command' as const, value: 'z' },
      ],
    };
    expect(buildCustomActions(target, config).map((action) => action.id)).toEqual([
      'custom:a',
      'custom:c',
    ]);
    expect(buildCustomActions(undefined, config)).toEqual([]);
    expect(buildShellElementActions(target, [], () => {})).toEqual([]);
    const shellTarget: ContextTarget = {
      ...target,
      shellElement: { elementId: 'omnibar', region: 'titlebar' },
    };
    const shellActions = buildShellElementActions(shellTarget, [], () => {});
    expect(shellActions.map((a) => a.id)).toEqual([
      'shell.edit-in-preferences',
      'shell.configure-element',
      'shell.remove-element',
    ]);
    // The omnibar's owned keys deep-link into Preferences (UX §15).
    expect(shellActions[0]?.submenu?.map((a) => a.id)).toContain(
      'shell.edit-in-preferences.general.omnibarLocation',
    );
  });
});
