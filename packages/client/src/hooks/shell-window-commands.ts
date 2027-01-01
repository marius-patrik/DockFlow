/**
 * Shell window/workspace commands (palette, file/edit basics, window manager, workspaces), registered by DockflowShell in App.tsx. Split from App.tsx; registration order preserved.
 */

import type React from 'react';
import { toast } from '@/components/ui/toast';
import { openClipboardManager } from '@/lib/clipboard';
import {
  applyLayoutPresetByIndex,
  applyTilingLayout,
  arrangeFloatingGrid,
  cascadeFloatingWindows,
  centreActiveFloatingWindow,
  clearWindowRule,
  closeActivePanel,
  createWorkspace,
  cycleDisplayZones,
  cycleFloatingWindow,
  cycleTilingLayout,
  cycleWindowFocusModeSetting,
  duplicateActiveWorkspace,
  equalizeSplits,
  focusWindowDirection,
  getWindowsMeta,
  maximizeActivePanel,
  minimizePanelById,
  moveActivePanelToAdjacentDisplayZone,
  moveActiveWindow,
  movePanelToAdjacentWorkspace,
  movePanelToWorkspace,
  navigateFocusHistory,
  pictureInPicturePanelById,
  removePanelFromScratchpad,
  reopenClosedEditor,
  resizeActiveWindow,
  saveLayoutPreset,
  sendPanelToScratchpad,
  setWindowRule,
  snapActivePanel,
  snapActivePanelToDisplayZone,
  stackWindowById,
  swapWindowDirection,
  switchAdjacentWorkspace,
  switchWorkspaceByIndex,
  TILING_LAYOUTS,
  toggleAlwaysOnTopById,
  toggleFloatActivePanel,
  togglePinPanelById,
  toggleScratchpad,
  toggleShowDesktop,
  toggleStickyPanelById,
  toggleWindowMode,
} from '@/lib/layout';
import { registerCommand } from '@/lib/register-command';
import { runActiveToolbarAction } from '@/lib/run-active-toolbar-action';
import { useAppStore } from '@/store/app-store';

export function registerShellWindowCommands(deps: {
  setPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
}): Array<() => void> {
  const { setPaletteOpen } = deps;
  return [
    registerCommand({
      id: 'palette.open',
      label: 'Command palette / open file',
      category: 'General',
      defaultBinding: 'mod+k',
      handler: () => setPaletteOpen((open) => !open),
    }),
    registerCommand({
      id: 'file.save',
      label: 'Save file',
      category: 'File',
      defaultBinding: 'mod+s',
      handler: () => runActiveToolbarAction('file.save'),
    }),
    registerCommand({
      id: 'edit.undo',
      label: 'Undo',
      category: 'Edit',
      defaultBinding: 'mod+z',
      handler: () => {
        if (!runActiveToolbarAction('edit.undo')) document.execCommand('undo');
      },
    }),
    registerCommand({
      id: 'edit.redo',
      label: 'Redo',
      category: 'Edit',
      defaultBinding: 'mod+shift+z',
      handler: () => {
        if (!runActiveToolbarAction('edit.redo')) document.execCommand('redo');
      },
    }),
    registerCommand({
      id: 'edit.clipboard-history',
      label: 'Clipboard history',
      category: 'Edit',
      defaultBinding: 'mod+shift+v',
      handler: openClipboardManager,
    }),
    registerCommand({
      id: 'db.run-sql',
      label: 'Run SQL',
      category: 'Database',
      defaultBinding: 'mod+enter',
      handler: () => runActiveToolbarAction('db.run-sql'),
    }),
    registerCommand({
      id: 'window.close-panel',
      label: 'Close active panel',
      category: 'Window',
      // Cmd/Ctrl+W: native (Tauri) delivers it once the macOS menu stops
      // claiming it (apps/native); a normal browser tab reserves it for
      // closing the browser tab, so web defaults to mod+alt+w and still
      // accepts mod+w where a browser delivers it (app window/fullscreen).
      defaultBinding: 'mod+w',
      webBinding: 'mod+alt+w',
      // macOS terminal keeps Ctrl+W (shell word-erase); Cmd+W closes.
      terminalCtrlPassthrough: true,
      handler: closeActivePanel,
    }),
    registerCommand({
      id: 'window.reopen-closed',
      label: 'Reopen closed editor',
      category: 'Window',
      defaultBinding: 'mod+shift+t',
      handler: reopenClosedEditor,
    }),
    registerCommand({
      id: 'editor.toggle-readonly',
      label: 'Toggle active editor readonly',
      category: 'Editor',
      defaultBinding: '',
      handler: () => {
        const state = useAppStore.getState();
        const activeId = state.activePanelId;
        if (!activeId?.startsWith('editor:')) return;
        const path = activeId.slice('editor:'.length);
        if (state.toggleReadonlyFile(path) === 'dirty') {
          toast.add({
            title: 'Save first',
            description: 'A file with unsaved changes cannot become readonly.',
          });
        }
      },
    }),
    registerCommand({
      id: 'window.toggle-pin-tab',
      label: 'Pin / unpin active tab',
      category: 'Window',
      defaultBinding: '',
      handler: () => {
        const activeId = useAppStore.getState().activePanelId;
        if (activeId) togglePinPanelById(activeId);
      },
    }),
    registerCommand({
      id: 'window.maximize',
      label: 'Maximize / restore panel',
      category: 'Window',
      defaultBinding: 'mod+shift+m',
      handler: maximizeActivePanel,
    }),
    // Desktop window manager (.agents/requirements/desktop-tiling.md): tiled and
    // floating windows are peers; all commands rebindable.
    ...TILING_LAYOUTS.map((layout) =>
      registerCommand({
        id: `window.tiling-${layout.id}`,
        label: `Tiling layout: ${layout.label}`,
        category: 'Window',
        defaultBinding: '',
        handler: () => applyTilingLayout(layout.id),
      }),
    ),
    registerCommand({
      id: 'window.tile-all-panels',
      label: 'Tile all panels (one window each)',
      category: 'Window',
      defaultBinding: '',
      handler: () => applyTilingLayout(getWindowsMeta().tilingLayout, true),
    }),
    registerCommand({
      id: 'window.cycle-tiling-layout',
      label: 'Cycle tiling layout',
      category: 'Window',
      defaultBinding: 'mod+alt+t',
      handler: () => cycleTilingLayout(),
    }),
    registerCommand({
      id: 'window.equalize-splits',
      label: 'Equalize splits',
      category: 'Window',
      defaultBinding: 'mod+alt+e',
      handler: () => equalizeSplits(),
    }),
    registerCommand({
      id: 'window.toggle-float',
      label: 'Float / tile window',
      category: 'Window',
      defaultBinding: 'mod+alt+f',
      handler: () => toggleFloatActivePanel(),
    }),
    registerCommand({
      id: 'window.minimize',
      label: 'Minimize window',
      category: 'Window',
      defaultBinding: 'mod+alt+m',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) minimizePanelById(id);
      },
    }),
    registerCommand({
      id: 'window.always-on-top',
      label: 'Toggle always on top',
      category: 'Window',
      defaultBinding: '',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) toggleAlwaysOnTopById(id);
      },
    }),
    registerCommand({
      id: 'window.raise',
      label: 'Raise window',
      category: 'Window',
      defaultBinding: 'mod+alt+pageup',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) stackWindowById(id, 'raise');
      },
    }),
    registerCommand({
      id: 'window.lower',
      label: 'Lower window',
      category: 'Window',
      defaultBinding: 'mod+alt+pagedown',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) stackWindowById(id, 'lower');
      },
    }),
    registerCommand({
      id: 'window.bring-to-front',
      label: 'Bring window to front',
      category: 'Window',
      defaultBinding: 'mod+alt+shift+pageup',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) stackWindowById(id, 'front');
      },
    }),
    registerCommand({
      id: 'window.send-to-back',
      label: 'Send window to back',
      category: 'Window',
      defaultBinding: 'mod+alt+shift+pagedown',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) stackWindowById(id, 'back');
      },
    }),
    registerCommand({
      id: 'window.picture-in-picture',
      label: 'Picture in picture',
      category: 'Window',
      defaultBinding: '',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) pictureInPicturePanelById(id);
      },
    }),
    registerCommand({
      id: 'window.rule-float-active',
      label: 'Window rule: always open this panel floating',
      category: 'Window',
      defaultBinding: '',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) setWindowRule({ match: id, mode: 'floating' });
      },
    }),
    registerCommand({
      id: 'window.rule-tile-active',
      label: 'Window rule: always open this panel tiled',
      category: 'Window',
      defaultBinding: '',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) setWindowRule({ match: id, mode: 'tiled' });
      },
    }),
    registerCommand({
      id: 'window.rule-clear-active',
      label: 'Window rule: clear rule for this panel',
      category: 'Window',
      defaultBinding: '',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) clearWindowRule(id);
      },
    }),
    registerCommand({
      id: 'window.overview',
      label: 'Window overview',
      category: 'Window',
      defaultBinding: 'mod+alt+o',
      handler: () => window.dispatchEvent(new CustomEvent('dockflow:window-overview')),
    }),
    ...(
      [
        ['left', 'mod+alt+left'],
        ['right', 'mod+alt+right'],
        ['up', 'mod+alt+up'],
        ['down', 'mod+alt+down'],
      ] as const
    ).flatMap(([direction, binding]) => [
      registerCommand({
        id: `window.focus-${direction}`,
        label: `Focus window ${direction}`,
        category: 'Window',
        defaultBinding: binding,
        handler: () => focusWindowDirection(direction),
      }),
      registerCommand({
        id: `window.swap-${direction}`,
        label: `Swap window ${direction}`,
        category: 'Window',
        defaultBinding: binding.replace('mod+alt+', 'mod+alt+shift+'),
        handler: () => swapWindowDirection(direction),
      }),
      registerCommand({
        id: `window.resize-${direction}`,
        label: `Resize window ${direction}`,
        category: 'Window',
        defaultBinding: binding.replace('mod+alt+', 'mod+alt+ctrl+'),
        handler: () => resizeActiveWindow(direction),
      }),
      registerCommand({
        id: `window.move-${direction}`,
        label: `Move floating window ${direction}`,
        category: 'Window',
        defaultBinding: '',
        handler: () => moveActiveWindow(direction),
      }),
    ]),
    ...(
      [
        ['left-half', 'Snap left half', 'mod+alt+1'],
        ['right-half', 'Snap right half', 'mod+alt+2'],
        ['top-half', 'Snap top half', ''],
        ['bottom-half', 'Snap bottom half', ''],
        ['top-left', 'Snap top-left quarter', ''],
        ['top-right', 'Snap top-right quarter', ''],
        ['bottom-left', 'Snap bottom-left quarter', ''],
        ['bottom-right', 'Snap bottom-right quarter', ''],
        ['full', 'Snap full screen', 'mod+alt+enter'],
      ] as const
    ).map(([zone, label, defaultBinding]) =>
      registerCommand({
        id: `window.snap-${zone}`,
        label,
        category: 'Window',
        defaultBinding,
        handler: () => snapActivePanel(zone),
      }),
    ),
    registerCommand({
      id: 'workspace.create',
      label: 'New workspace',
      category: 'Window',
      defaultBinding: 'mod+alt+n',
      handler: () => createWorkspace(),
    }),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => [
      registerCommand({
        id: `workspace.switch-${n}`,
        label: `Switch to workspace ${n}`,
        category: 'Window',
        defaultBinding: `mod+ctrl+${n}`,
        handler: () => switchWorkspaceByIndex(n - 1),
      }),
      registerCommand({
        id: `workspace.move-window-${n}`,
        label: `Move window to workspace ${n}`,
        category: 'Window',
        defaultBinding: `mod+ctrl+shift+${n}`,
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          const slot = getWindowsMeta().workspaces[n - 1];
          if (id && slot) movePanelToWorkspace(id, slot.id);
        },
      }),
    ]),
    registerCommand({
      id: 'window.cascade-floating',
      label: 'Cascade floating windows',
      category: 'Window',
      defaultBinding: '',
      handler: () => cascadeFloatingWindows(),
    }),
    registerCommand({
      id: 'window.centre-floating',
      label: 'Centre floating window',
      category: 'Window',
      defaultBinding: '',
      handler: () => centreActiveFloatingWindow(),
    }),
    registerCommand({
      id: 'window.cycle-floating',
      label: 'Cycle floating windows',
      category: 'Window',
      defaultBinding: '',
      handler: () => cycleFloatingWindow(1),
    }),
    registerCommand({
      id: 'window.cycle-floating-reverse',
      label: 'Cycle floating windows (reverse)',
      category: 'Window',
      defaultBinding: '',
      handler: () => cycleFloatingWindow(-1),
    }),
    registerCommand({
      id: 'window.toggle-sticky',
      label: 'Toggle sticky window (all workspaces)',
      category: 'Window',
      defaultBinding: 'mod+alt+s',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) toggleStickyPanelById(id);
      },
    }),
    registerCommand({
      id: 'window.show-desktop',
      label: 'Show desktop (minimize/restore all)',
      category: 'Window',
      defaultBinding: 'mod+alt+d',
      handler: () => toggleShowDesktop(),
    }),
    registerCommand({
      id: 'window.scratchpad-send',
      label: 'Send window to scratchpad',
      category: 'Window',
      defaultBinding: 'mod+alt+shift+s',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) sendPanelToScratchpad(id);
      },
    }),
    registerCommand({
      id: 'window.scratchpad-toggle',
      label: 'Toggle scratchpad window',
      category: 'Window',
      defaultBinding: 'mod+alt+`',
      handler: () => toggleScratchpad(),
    }),
    registerCommand({
      id: 'window.scratchpad-remove',
      label: 'Remove window from scratchpad',
      category: 'Window',
      defaultBinding: '',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) removePanelFromScratchpad(id);
      },
    }),
    registerCommand({
      id: 'window.focus-back',
      label: 'Focus previous window (history)',
      category: 'Window',
      defaultBinding: 'mod+alt+,',
      handler: () => navigateFocusHistory(-1),
    }),
    registerCommand({
      id: 'window.focus-forward',
      label: 'Focus next window (history)',
      category: 'Window',
      defaultBinding: 'mod+alt+.',
      handler: () => navigateFocusHistory(1),
    }),
    registerCommand({
      id: 'window.move-mode',
      label: 'Move window mode (arrows/hjkl, Enter to exit)',
      category: 'Window',
      defaultBinding: 'mod+alt+shift+m',
      handler: () => toggleWindowMode('move'),
    }),
    registerCommand({
      id: 'window.resize-mode',
      label: 'Resize window mode (arrows/hjkl, Enter to exit)',
      category: 'Window',
      defaultBinding: 'mod+alt+shift+r',
      handler: () => toggleWindowMode('resize'),
    }),
    registerCommand({
      id: 'window.cycle-focus-mode',
      label: 'Cycle window focus mode',
      category: 'Window',
      defaultBinding: '',
      handler: () => cycleWindowFocusModeSetting(),
    }),
    registerCommand({
      id: 'window.arrange-floating-grid',
      label: 'Arrange floating windows in grid',
      category: 'Window',
      defaultBinding: '',
      handler: () => arrangeFloatingGrid(),
    }),
    registerCommand({
      id: 'window.save-layout-preset',
      label: 'Save layout preset',
      category: 'Window',
      defaultBinding: '',
      handler: () => saveLayoutPreset(),
    }),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
      registerCommand({
        id: `window.apply-layout-preset-${n}`,
        label: `Apply layout preset ${n}`,
        category: 'Window',
        defaultBinding: '',
        handler: () => applyLayoutPresetByIndex(n - 1),
      }),
    ),
    registerCommand({
      id: 'window.cycle-display-zones',
      label: 'Cycle display zones layout',
      category: 'Window',
      defaultBinding: '',
      handler: () => cycleDisplayZones(),
    }),
    registerCommand({
      id: 'window.move-to-next-display',
      label: 'Move window to next display zone',
      category: 'Window',
      defaultBinding: 'mod+alt+shift+]',
      handler: () => moveActivePanelToAdjacentDisplayZone(1),
    }),
    registerCommand({
      id: 'window.move-to-previous-display',
      label: 'Move window to previous display zone',
      category: 'Window',
      defaultBinding: 'mod+alt+shift+[',
      handler: () => moveActivePanelToAdjacentDisplayZone(-1),
    }),
    ...[1, 2, 3, 4].map((n) =>
      registerCommand({
        id: `window.snap-to-display-${n}`,
        label: `Snap window to display zone ${n}`,
        category: 'Window',
        defaultBinding: '',
        handler: () => snapActivePanelToDisplayZone(n - 1),
      }),
    ),
    registerCommand({
      id: 'workspace.duplicate',
      label: 'Duplicate workspace',
      category: 'Window',
      defaultBinding: '',
      handler: () => duplicateActiveWorkspace(),
    }),
    registerCommand({
      id: 'workspace.next',
      label: 'Next workspace',
      category: 'Window',
      defaultBinding: 'mod+ctrl+right',
      handler: () => switchAdjacentWorkspace(1),
    }),
    registerCommand({
      id: 'workspace.previous',
      label: 'Previous workspace',
      category: 'Window',
      defaultBinding: 'mod+ctrl+left',
      handler: () => switchAdjacentWorkspace(-1),
    }),
    registerCommand({
      id: 'workspace.move-window-next',
      label: 'Move window to next workspace and follow',
      category: 'Window',
      defaultBinding: 'mod+ctrl+shift+right',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) movePanelToAdjacentWorkspace(id, 1);
      },
    }),
    registerCommand({
      id: 'workspace.move-window-previous',
      label: 'Move window to previous workspace and follow',
      category: 'Window',
      defaultBinding: 'mod+ctrl+shift+left',
      handler: () => {
        const id = useAppStore.getState().activePanelId;
        if (id) movePanelToAdjacentWorkspace(id, -1);
      },
    }),
  ];
}
