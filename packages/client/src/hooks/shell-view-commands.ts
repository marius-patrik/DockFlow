import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  EDITOR_ACTION_COMMANDS,
  runEditorAction,
} from '@dockflow/plugin-code/functions/editor-actions';
import { EDITOR_GROUP_LAYOUTS } from '@dockflow/plugin-code/functions/editor-group-layout';
import { toggleEditorViewSetting } from '@dockflow/plugin-code/functions/editor-options/toggle-editor-view-setting';
import {
  SNIPPETS_PATH,
  SNIPPETS_TEMPLATE,
} from '@dockflow/plugin-code/functions/snippets/parse-code-snippets';
import {
  parseWorkspaceSymbolResults,
  WORKSPACE_SYMBOL_QUERY,
} from '@dockflow/plugin-code/functions/symbols/parse-workspace-symbol-results';
import { parseWorkspaceTasks } from '@dockflow/plugin-code/functions/tasks/parse-workspace-tasks';
import { navigateShellPanelHistory } from '@/lib/navigate-shell-panel-history';
import { requestLineReveal } from '@/lib/request-line-reveal';
import { runToolbarAction } from '@/lib/run-toolbar-action';
/**
 * Shell view/help/file/terminal commands, registered by DockflowShell in App.tsx after the window commands. Split from App.tsx; registration order preserved.
 */

import { endpointCredentials, endpointUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import { resolveUpdateChannel } from '@dockflow/lib/workbench-options/resolve-settings-batch4';
import { registerVscodeCommandAliases } from '@dockflow/plugin-code/functions/vscode-command-aliases';
import type React from 'react';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { collectAuditedElements } from '@/lib/accessibility/collect-audited-elements';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { APP_VERSION } from '@/lib/help/app-version';
import { registerCommand, runCommandById } from '@/lib/keybindings';
import {
  activatePanelById,
  applyEditorGroupLayout,
  closeActivePanel,
  editorPanelId,
  focusEditorGroup,
  moveActivePanelToSecondarySidebar,
  openPanel,
  openSearchEditor,
  PANEL_IDS,
  panelTitle,
  splitPanel,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from '@/lib/layout';
import { a11yAudit } from '@/lib/measurement/a11y-audit';
import { requestPaletteOpen } from '@/lib/palette/palette-open-request';
import { replaceDynamicCommands } from '@/lib/palette/replace-dynamic-commands';
import { requestSettingsTab } from '@/lib/palette/settings-tab-request';

import { loadLocalSettings, updateSettingsValues } from '@/lib/settings';
import { runActiveToolbarAction } from '@/lib/toolbar';
import type { AppClient } from '@/lib/trpc';
import { stepUiScale } from '@/lib/ui-scale/step-ui-scale';
import { useAppStore } from '@/store/app-store';

export type ShellHelpSection =
  'context' | 'tour' | 'setup' | 'whats-new' | 'docs' | 'about' | 'report' | null;

export function registerShellViewCommands(deps: {
  client: AppClient;
  toggleZenRef: { current: () => void };
  lastPinnedPlacement: { current: string };
  setShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setHelpSection: React.Dispatch<React.SetStateAction<ShellHelpSection>>;
  setHelpContextPanelId: React.Dispatch<React.SetStateAction<string | null>>;
}): Array<() => void> {
  const {
    client,
    toggleZenRef,
    lastPinnedPlacement,
    setShortcutsOpen,
    setHelpSection,
    setHelpContextPanelId,
  } = deps;
  return [
    registerCommand({
      id: 'view.split-right',
      label: 'Split right',
      category: 'View',
      defaultBinding: 'mod+\\',
      handler: () => splitPanel('right'),
    }),
    registerCommand({
      id: 'view.split-below',
      label: 'Split below',
      category: 'View',
      defaultBinding: 'mod+shift+\\',
      handler: () => splitPanel('below'),
    }),
    ...EDITOR_GROUP_LAYOUTS.map((preset) =>
      registerCommand({
        id: `view.editor-layout-${preset.id}`,
        label: `Editor Layout: ${preset.label}`,
        category: 'View',
        defaultBinding: '',
        handler: () => applyEditorGroupLayout(preset.id),
      }),
    ),
    registerCommand({
      id: 'view.toggle-secondary-panel',
      label: 'Toggle secondary panel',
      category: 'View',
      defaultBinding: 'mod+j',
      handler: toggleSecondaryPanel,
    }),
    registerCommand({
      id: 'view.toggle-secondary-sidebar',
      label: 'Toggle secondary sidebar',
      category: 'View',
      defaultBinding: 'mod+alt+b',
      handler: toggleSecondarySidebar,
    }),
    registerCommand({
      id: 'view.toggle-zen',
      label: 'Toggle Zen Mode',
      category: 'View',
      defaultBinding: 'mod+k z',
      handler: () => toggleZenRef.current(),
    }),
    registerCommand({
      id: 'view.toggle-centered-layout',
      label: 'Toggle Centred Layout',
      category: 'View',
      defaultBinding: '',
      handler: () =>
        updateSettingsValues({
          'general.centeredLayout': loadLocalSettings().values['general.centeredLayout'] !== true,
        }),
    }),
    // UI zoom keeps mod+=/-/0 free for the Browser/PDF panels' own
    // zoom, so the whole-interface scale lives on mod+alt+=/-/0.
    ...(
      [
        ['view.zoom-in', 'Zoom in (UI)', 'mod+alt+=', 1],
        ['view.zoom-out', 'Zoom out (UI)', 'mod+alt+-', -1],
      ] as const
    ).map(([id, label, defaultBinding, direction]) =>
      registerCommand({
        id,
        label,
        category: 'View',
        defaultBinding,
        handler: () =>
          updateSettingsValues({
            'appearance.uiScale': stepUiScale(
              loadLocalSettings().values['appearance.uiScale'],
              direction,
            ),
          }),
      }),
    ),
    registerCommand({
      id: 'view.zoom-reset',
      label: 'Reset zoom (UI)',
      category: 'View',
      defaultBinding: 'mod+alt+0',
      handler: () => updateSettingsValues({ 'appearance.uiScale': 100 }),
    }),
    registerCommand({
      id: 'view.edit-shell-layout',
      label: 'Edit shell layout',
      category: 'View',
      defaultBinding: 'mod+shift+l',
      handler: () => {
        const store = useAppStore.getState();
        store.setShellEditMode(!store.shellEditMode);
      },
    }),
    registerCommand({
      id: 'help.contextual',
      label: 'Help for this panel',
      category: 'Help',
      defaultBinding: '',
      handler: () => {
        setHelpContextPanelId(useAppStore.getState().activePanelId);
        setHelpSection('context');
      },
    }),
    registerCommand({
      id: 'help.shortcuts',
      label: 'Keyboard shortcuts',
      category: 'Help',
      defaultBinding: 'shift+/',
      handler: () => setShortcutsOpen((open) => !open),
    }),
    registerCommand({
      id: 'help.accessibility-audit',
      label: 'Run accessibility audit on this surface',
      category: 'Help',
      defaultBinding: '',
      handler: () => {
        // Live collection over the rendered surface (UX §8): names,
        // voice-control label-in-name, target size, switch scan order.
        const controls = collectAuditedElements(document);
        const findings = a11yAudit(controls);
        if (!findings.length) {
          toast.add({
            title: i18n.t('workbenchCommands.a11yAuditClean', {
              count: controls.length,
            }),
          });
          return;
        }
        const report = findings
          .map((finding) => `${finding.rule} ${finding.id}: ${finding.detail}`)
          .join('\n');
        void navigator.clipboard?.writeText(report).catch((error: unknown) => {
          reportCaughtError('copy a11y audit report in shell view commands', error);
        });
        toast.add({
          title: i18n.t('workbenchCommands.a11yAuditFindings', {
            count: findings.length,
            controls: controls.length,
          }),
          description: i18n.t('workbenchCommands.a11yAuditCopied'),
        });
      },
    }),
    ...(
      [
        ['help.tour', 'Guided tour', 'tour'],
        ['help.setup', 'Setup checklist', 'setup'],
        ['help.whats-new', "What's new", 'whats-new'],
        ['help.about', 'About Dockflow', 'about'],
        ['help.report-problem', 'Report a problem', 'report'],
      ] as const
    ).map(([id, label, section]) =>
      registerCommand({
        id,
        label,
        category: 'Help',
        defaultBinding: '',
        handler: () => setHelpSection(section),
      }),
    ),
    registerCommand({
      id: 'general.settings',
      label: 'Open preferences',
      category: 'General',
      defaultBinding: 'mod+,',
      handler: () => openPanel('settings'),
    }),
    ...PANEL_IDS.map((id) =>
      registerCommand({
        id: `panel.open.${id}`,
        label: `Open ${panelTitle(id)}`,
        category: 'Panels',
        defaultBinding: '',
        handler: () => openPanel(id),
      }),
    ),
    // Canonical targets for command aliases (VS Code catalogue in
    // lib/vscode-command-aliases.ts): toolbar-delegating like file.save,
    // plus settings-tab and terminal toggles.
    registerCommand({
      id: 'file.save-as',
      label: 'Save as',
      category: 'File',
      defaultBinding: '',
      handler: () => runActiveToolbarAction('file.save-as'),
    }),
    ...(
      [
        ['git.stage-all-command', 'Stage all changes', 'git.stage-all'],
        ['git.unstage-all-command', 'Unstage all changes', 'git.unstage-all'],
        ['git.commit-command', 'Commit', 'git.commit'],
        ['git.pull-command', 'Pull', 'git.pull'],
        ['git.push-command', 'Push', 'git.push'],
        ['git.branch-command', 'Create branch', 'git.new-branch'],
        ['git.checkout-command', 'Checkout branch', 'git.branches'],
        ['git.stash-command', 'Stash changes', 'git.stash'],
        ['git.merge-command', 'Merge branch', 'git.merge'],
      ] as const
    ).map(([id, label, actionId]) =>
      registerCommand({
        id,
        label,
        category: 'Source Control',
        defaultBinding: '',
        handler: () => runActiveToolbarAction(actionId),
      }),
    ),
    registerCommand({
      id: 'search.open-editor',
      label: 'Open new search editor',
      category: 'Search',
      defaultBinding: '',
      handler: () => {
        const selected = window.getSelection()?.toString().trim() ?? '';
        openSearchEditor(
          selected && !selected.includes('\n') ? { query: selected.slice(0, 200) } : undefined,
        );
      },
    }),
    registerCommand({
      id: 'terminal.toggle',
      label: 'Toggle terminal',
      category: 'Terminal',
      defaultBinding: '',
      handler: () => {
        if (useAppStore.getState().activePanelId === 'terminal') closeActivePanel();
        else openPanel('terminal');
      },
    }),
    ...(
      [
        ['general.keybindings', 'Open keyboard shortcuts', 'keybindings'],
        ['general.select-theme', 'Select colour theme / profile', 'profiles'],
        ['general.settings-json', 'Open preferences JSON', 'json'],
        ['general.keybindings-json', 'Open keybindings JSON', 'keybindings'],
        ['general.select-icon-theme', 'Select icon theme / profile', 'profiles'],
        ['general.manage-profiles', 'Manage profiles', 'profiles'],
        ['general.extensions', 'Show extensions (language servers)', 'language-servers'],
        ['general.plugins', 'Show plugins', 'plugins'],
        ['general.sync-configure', 'Configure preferences sync', 'form'],
      ] as const
    ).map(([id, label, tab]) =>
      registerCommand({
        id,
        label,
        category: 'General',
        defaultBinding: '',
        handler: () => {
          requestSettingsTab(tab);
          // Profiles & themes live in Appearance, not Preferences.
          openPanel(tab === 'profiles' ? 'appearance' : 'settings');
        },
      }),
    ),
    // Editor actions on the active panel's Monaco editor, via the
    // editor-action bus. Canonical ids are the Monaco/VS Code action
    // ids themselves; no default bindings — keymaps are profile data.
    ...EDITOR_ACTION_COMMANDS.map(([id, label]) =>
      registerCommand({
        id,
        label,
        category: 'Editor',
        defaultBinding: '',
        handler: () => {
          runEditorAction(useAppStore.getState().activePanelId, id);
        },
      }),
    ),
    // Minimap / word-wrap toggles (UX §20 Code editor): flip the real
    // editor settings so every Monaco surface follows and it persists.
    ...(
      [
        ['editor.action.toggleMinimap', 'Toggle minimap', 'editor.minimap'],
        ['editor.action.toggleWordWrap', 'Toggle word wrap', 'editor.wordWrap'],
      ] as const
    ).map(([id, label, key]) =>
      registerCommand({
        id,
        label,
        category: 'Editor',
        defaultBinding: '',
        handler: () => {
          const current = loadLocalSettings().values[key];
          updateSettingsValues({ [key]: toggleEditorViewSetting(key, current) });
        },
      }),
    ),
    registerCommand({
      id: 'file.save-all',
      label: 'Save all',
      category: 'File',
      defaultBinding: '',
      handler: () => {
        const dirty = useAppStore.getState().dirtyFiles;
        for (const [path, isDirty] of Object.entries(dirty)) {
          if (isDirty) runToolbarAction(editorPanelId(path), 'file.save');
        }
      },
    }),
    registerCommand({
      id: 'view.toggle-fullscreen',
      label: 'Toggle full screen',
      category: 'View',
      defaultBinding: '',
      handler: () => {
        if (document.fullscreenElement)
          void document.exitFullscreen().catch((error: unknown) => {
            ignoreCaughtError(
              'toggle fullscreen in shell view commands',
              error,
              'browser may deny fullscreen transitions',
            );
          });
        else
          void document.documentElement.requestFullscreen().catch((error: unknown) => {
            ignoreCaughtError(
              'toggle fullscreen in shell view commands',
              error,
              'browser may deny fullscreen transitions',
            );
          });
      },
    }),
    registerCommand({
      id: 'view.toggle-activity-bar',
      label: 'Toggle activity bar',
      category: 'View',
      defaultBinding: '',
      handler: () => {
        const current = loadLocalSettings().values['general.pinnedPlacement'];
        if (current === 'hidden') {
          updateSettingsValues({
            'general.pinnedPlacement': lastPinnedPlacement.current,
          });
        } else {
          if (typeof current === 'string') lastPinnedPlacement.current = current;
          updateSettingsValues({ 'general.pinnedPlacement': 'hidden' });
        }
      },
    }),
    // Batch-3 canonicals (.agents/requirements/vscode-commands-batch3.md):
    // search reveal, terminal/window, focus/move, panel history.
    ...(
      [
        ['search.show', 'Find in files', false],
        ['search.show-replace', 'Replace in files', true],
      ] as const
    ).map(([id, label, replace]) =>
      registerCommand({
        id,
        label,
        category: 'Search',
        defaultBinding: '',
        handler: () => {
          runCommandById('view.show-search');
          if (replace) {
            requestAnimationFrame(() =>
              window.dispatchEvent(new CustomEvent('dockflow:search-replace')),
            );
          }
        },
      }),
    ),
    registerCommand({
      id: 'terminal.new',
      label: 'New terminal',
      category: 'Terminal',
      defaultBinding: '',
      handler: () => openPanel('terminal'),
    }),
    registerCommand({
      id: 'window.new',
      label: 'New window',
      category: 'Window',
      defaultBinding: '',
      handler: () => window.open(window.location.href, '_blank'),
    }),
    registerCommand({
      id: 'window.close',
      label: 'Close window',
      category: 'Window',
      defaultBinding: '',
      handler: () => window.close(),
    }),
    // Editor-group focus (VS Code Ctrl+1..9): first..eighth + last,
    // all through focusEditorGroup; a group that does not exist
    // leaves focus unchanged.
    ...(
      [
        ['view.focus-first-group', 'Focus first editor group', 1],
        ['view.focus-group-2', 'Focus second editor group', 2],
        ['view.focus-group-3', 'Focus third editor group', 3],
        ['view.focus-group-4', 'Focus fourth editor group', 4],
        ['view.focus-group-5', 'Focus fifth editor group', 5],
        ['view.focus-group-6', 'Focus sixth editor group', 6],
        ['view.focus-group-7', 'Focus seventh editor group', 7],
        ['view.focus-group-8', 'Focus eighth editor group', 8],
        ['view.focus-last-group', 'Focus last editor group', 'last'],
      ] as const
    ).map(([id, label, target]) =>
      registerCommand({
        id,
        label,
        category: 'View',
        defaultBinding: '',
        handler: () => focusEditorGroup(target),
      }),
    ),
    registerCommand({
      id: 'view.move-panel-to-secondary-sidebar',
      label: 'Move panel to secondary sidebar',
      category: 'View',
      defaultBinding: '',
      handler: () => moveActivePanelToSecondarySidebar(),
    }),
    ...(
      [
        ['window.navigate-back', 'Navigate back', -1],
        ['window.navigate-forward', 'Navigate forward', 1],
      ] as const
    ).map(([id, label, direction]) =>
      registerCommand({
        id,
        label,
        category: 'Window',
        defaultBinding: '',
        handler: () => {
          const panelId = navigateShellPanelHistory(direction);
          if (panelId) activatePanelById(panelId);
        },
      }),
    ),
    // Batch-4 canonicals (.agents/requirements/vscode-commands-batch4.md):
    // open folder, updates, snippets, tasks, workspace symbols.
    registerCommand({
      id: 'file.open-folder',
      label: 'Open folder / workspace',
      category: 'File',
      defaultBinding: '',
      handler: () => {
        openPanel('files');
        requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('dockflow:open-folder')));
      },
    }),
    registerCommand({
      id: 'general.check-for-updates',
      label: 'Check for updates',
      category: 'General',
      defaultBinding: '',
      handler: () => {
        const channel = resolveUpdateChannel(loadLocalSettings().values['update.channel']);
        if (channel === 'none') {
          toast.add({
            title: i18n.t('workbenchCommands.updatesOff'),
            description: i18n.t('workbenchCommands.updatesOffHint'),
          });
          return;
        }
        void fetch(endpointUrl('/api/health'), { credentials: endpointCredentials() })
          .then((response) => {
            if (!response.ok) throw new Error(String(response.status));
            toast.add({
              title: i18n.t('workbenchCommands.upToDate', { version: APP_VERSION }),
              description: i18n.t('workbenchCommands.upToDateHint', { channel }),
            });
          })
          .catch((error: unknown) =>
            toast.add({
              title: i18n.t('workbenchCommands.updateCheckFailed'),
              description: error instanceof Error ? error.message : String(error),
            }),
          );
      },
    }),
    registerCommand({
      id: 'file.open-by-path',
      label: 'Open file by path',
      category: 'File',
      defaultBinding: '',
      argument: { prompt: 'File path', placeholder: 'packages/client/src/App.tsx' },
      handler: (path) => {
        if (path) useAppStore.getState().openFile(path);
      },
    }),
    registerCommand({
      id: 'search.find-in-files',
      label: 'Find in files',
      category: 'Search',
      defaultBinding: '',
      argument: { prompt: 'Search text', placeholder: 'text to find across the workspace' },
      handler: (query) => openSearchEditor(query ? { query } : {}),
    }),
    registerCommand({
      id: 'editor.configure-snippets',
      label: 'Configure user snippets',
      category: 'Editor',
      defaultBinding: '',
      handler: () => {
        void (async () => {
          const existing = await client.files.readOptional.query({ path: SNIPPETS_PATH });
          if (!existing) {
            await client.files.write.mutate({
              path: SNIPPETS_PATH,
              content: SNIPPETS_TEMPLATE,
            });
          }
          useAppStore.getState().openFile(SNIPPETS_PATH);
        })().catch((error: unknown) =>
          toast.add({
            title: i18n.t('workbenchCommands.snippetsFailed'),
            description: error instanceof Error ? error.message : String(error),
          }),
        );
      },
    }),
    registerCommand({
      id: 'tasks.run',
      label: 'Run task',
      category: 'Tasks',
      defaultBinding: '',
      handler: () => {
        fireAndForget(
          'run task in shell view commands',
          (async () => {
            const read = async (path: string) => {
              try {
                return (await client.files.read.query({ path })).content;
              } catch (error) {
                ignoreCaughtError(
                  'read task file in shell view commands',
                  error,
                  'absent or unreadable path is the expected probe outcome',
                );
                return null;
              }
            };
            const tasks = parseWorkspaceTasks(
              await read('package.json'),
              await read('.vscode/tasks.json'),
            );
            if (tasks.length === 0) {
              toast.add({
                title: i18n.t('workbenchCommands.noTasks'),
                description: i18n.t('workbenchCommands.noTasksHint'),
              });
              return;
            }
            replaceDynamicCommands(
              'workspace-tasks',
              tasks.map((task) => ({
                id: `tasks.run.${task.id}`,
                label: i18n.t('workbenchCommands.runTask', { label: task.label }),
                category: 'Tasks',
                defaultBinding: '',
                handler: () => {
                  openPanel('terminal');
                  requestAnimationFrame(() =>
                    window.dispatchEvent(
                      new CustomEvent('dockflow:terminal-run', {
                        detail: { command: task.command },
                      }),
                    ),
                  );
                },
              })),
            );
            requestPaletteOpen(i18n.t('workbenchCommands.runTask', { label: '' }).trim());
          })(),
        );
      },
    }),
    registerCommand({
      id: 'editor.show-all-symbols',
      label: 'Go to symbol in workspace',
      category: 'Editor',
      defaultBinding: '',
      handler: () => {
        void (async () => {
          const { results } = await client.files.search.query({
            query: WORKSPACE_SYMBOL_QUERY,
            options: { regex: true, caseSensitive: true, maxResults: 1000 },
          });
          const symbols = parseWorkspaceSymbolResults(results);
          if (symbols.length === 0) {
            toast.add({ title: i18n.t('workbenchCommands.noSymbols') });
            return;
          }
          replaceDynamicCommands(
            'workspace-symbols',
            symbols.map((symbol) => ({
              id: `symbol.${symbol.path}:${symbol.line}`,
              label: `${i18n.t('workbenchCommands.symbol', { name: symbol.name })} — ${symbol.kind} · ${symbol.path}:${symbol.line}`,
              category: 'Symbols',
              defaultBinding: '',
              handler: () => {
                useAppStore.getState().openFile(symbol.path);
                requestLineReveal(symbol.path, symbol.line);
              },
            })),
          );
          requestPaletteOpen(i18n.t('workbenchCommands.symbol', { name: '' }).trim());
        })().catch((error: unknown) =>
          toast.add({
            title: i18n.t('workbenchCommands.noSymbols'),
            description: error instanceof Error ? error.message : String(error),
          }),
        );
      },
    }),
    registerVscodeCommandAliases(),
  ];
}
