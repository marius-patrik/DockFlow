import type { CommandAlias } from '@dockflow/lib/keybindings';
import { registerCommandAlias } from '@dockflow/lib/keybindings';

/**
 * VS Code command catalogue (parity §30): VS Code id/title/category as
 * alias data over existing Dockflow commands. Only commands with a real
 * Dockflow handler are listed — the debug commands stay out until a
 * debug-adapter surface exists, never faked. Editor actions need no
 * alias: the shell registers them canonically under their Monaco /
 * VS Code ids (`EDITOR_ACTION_COMMANDS` in lib/editor-actions.ts).
 *
 * Aliases carry no default binding: the VS Code keymap ships as profile
 * data (`keybindings.overrides` in .data/resourcepacks/vscode/profiles/keybindings.yaml), so
 * other profiles keep Dockflow bindings and any profile can ship its
 * own keymap the same way.
 */
export const VSCODE_COMMAND_ALIASES: readonly CommandAlias[] = [
  {
    id: 'workbench.action.showCommands',
    label: 'Show All Commands',
    category: 'View',
    targetId: 'palette.open',
  },
  {
    id: 'workbench.action.quickOpen',
    label: 'Go to File...',
    category: 'View',
    targetId: 'palette.open',
  },
  {
    id: 'workbench.action.toggleSidebarVisibility',
    label: 'Toggle Primary Side Bar',
    category: 'View',
    targetId: 'view.toggle-sidebar',
  },
  {
    id: 'workbench.action.togglePanel',
    label: 'Toggle Panel',
    category: 'View',
    targetId: 'view.toggle-secondary-panel',
  },
  {
    id: 'workbench.action.toggleAuxiliaryBar',
    label: 'Toggle Secondary Side Bar',
    category: 'View',
    targetId: 'view.toggle-secondary-sidebar',
  },
  {
    id: 'workbench.action.toggleZenMode',
    label: 'Toggle Zen Mode',
    category: 'View',
    targetId: 'view.toggle-zen',
  },
  { id: 'workbench.action.zoomIn', label: 'Zoom In', category: 'View', targetId: 'view.zoom-in' },
  {
    id: 'workbench.action.zoomOut',
    label: 'Zoom Out',
    category: 'View',
    targetId: 'view.zoom-out',
  },
  {
    id: 'workbench.action.zoomReset',
    label: 'Reset Zoom',
    category: 'View',
    targetId: 'view.zoom-reset',
  },
  {
    id: 'workbench.view.explorer',
    label: 'Show Explorer',
    category: 'View',
    targetId: 'panel.open.files',
  },
  {
    id: 'workbench.view.scm',
    label: 'Show Source Control',
    category: 'View',
    targetId: 'panel.open.git',
  },
  {
    id: 'workbench.action.files.newUntitledFile',
    label: 'New Untitled Text File',
    category: 'File',
    targetId: 'panel.open.document',
  },
  { id: 'workbench.action.files.save', label: 'Save', category: 'File', targetId: 'file.save' },
  {
    id: 'workbench.action.files.saveAs',
    label: 'Save As...',
    category: 'File',
    targetId: 'file.save-as',
  },
  {
    id: 'workbench.action.closeActiveEditor',
    label: 'Close Editor',
    category: 'View',
    targetId: 'window.close-panel',
  },
  {
    id: 'workbench.action.reopenClosedEditor',
    label: 'Reopen Closed Editor',
    category: 'View',
    targetId: 'window.reopen-closed',
  },
  {
    id: 'workbench.action.splitEditor',
    label: 'Split Editor Right',
    category: 'View',
    targetId: 'view.split-right',
  },
  {
    id: 'workbench.action.terminal.toggleTerminal',
    label: 'Toggle Terminal',
    category: 'Terminal',
    targetId: 'terminal.toggle',
  },
  {
    id: 'workbench.action.openSettings',
    label: 'Open Settings (UI)',
    category: 'Preferences',
    targetId: 'general.settings',
  },
  {
    id: 'workbench.action.openKeybindings',
    label: 'Open Keyboard Shortcuts (UI)',
    category: 'Preferences',
    targetId: 'general.keybindings',
  },
  {
    id: 'workbench.action.selectTheme',
    label: 'Color Theme',
    category: 'Preferences',
    targetId: 'general.select-theme',
  },
  {
    id: 'workbench.action.openWalkthrough',
    label: 'Open Walkthrough...',
    category: 'Help',
    targetId: 'help.tour',
  },
  { id: 'workbench.action.about', label: 'About', category: 'Help', targetId: 'help.about' },
  {
    id: 'workbench.action.customizeLayout',
    label: 'Customize Layout...',
    category: 'View',
    targetId: 'view.edit-shell-layout',
  },
  {
    id: 'git.stage',
    label: 'Stage All Changes',
    category: 'Git',
    targetId: 'git.stage-all-command',
  },
  {
    id: 'git.unstage',
    label: 'Unstage All Changes',
    category: 'Git',
    targetId: 'git.unstage-all-command',
  },
  { id: 'git.commit', label: 'Commit', category: 'Git', targetId: 'git.commit-command' },
  { id: 'git.pull', label: 'Pull', category: 'Git', targetId: 'git.pull-command' },
  { id: 'git.push', label: 'Push', category: 'Git', targetId: 'git.push-command' },
  { id: 'git.sync', label: 'Sync', category: 'Git', targetId: 'git.sync-command' },
  {
    id: 'search.action.openNewEditor',
    label: 'Open New Search Editor',
    category: 'Search',
    targetId: 'search.open-editor',
  },
  {
    id: 'workbench.action.toggleFullScreen',
    label: 'Toggle Full Screen',
    category: 'View',
    targetId: 'view.toggle-fullscreen',
  },
  {
    id: 'workbench.view.search',
    label: 'Show Search',
    category: 'View',
    targetId: 'view.show-search',
  },
  {
    id: 'workbench.action.files.openFile',
    label: 'Open File...',
    category: 'File',
    targetId: 'palette.open',
  },
  {
    id: 'workbench.action.files.saveAll',
    label: 'Save All',
    category: 'File',
    targetId: 'file.save-all',
  },
  {
    id: 'workbench.action.openSettingsJson',
    label: 'Open User Settings (JSON)',
    category: 'Preferences',
    targetId: 'general.settings-json',
  },
  {
    id: 'workbench.action.openKeybindingsJson',
    label: 'Open Keyboard Shortcuts (JSON)',
    category: 'Preferences',
    targetId: 'general.keybindings-json',
  },
  {
    id: 'workbench.action.selectIconTheme',
    label: 'File Icon Theme',
    category: 'Preferences',
    targetId: 'general.select-icon-theme',
  },
  {
    id: 'workbench.action.manageProfiles',
    label: 'Profiles',
    category: 'Preferences',
    targetId: 'general.manage-profiles',
  },
  {
    id: 'workbench.profiles.switchProfile',
    label: 'Switch Profile...',
    category: 'Preferences',
    targetId: 'general.manage-profiles',
  },
  {
    id: 'workbench.action.toggleActivityBarVisibility',
    label: 'Toggle Activity Bar Visibility',
    category: 'View',
    targetId: 'view.toggle-activity-bar',
  },
  {
    id: 'workbench.action.gotoLine',
    label: 'Go to Line/Column...',
    category: 'Go',
    targetId: 'editor.action.gotoLine',
  },
  {
    id: 'workbench.action.gotoSymbol',
    label: 'Go to Symbol in Editor...',
    category: 'Go',
    targetId: 'editor.action.quickOutline',
  },
  {
    id: 'workbench.action.findInFiles',
    label: 'Find in Files',
    category: 'Search',
    targetId: 'search.show',
  },
  {
    id: 'workbench.action.replaceInFiles',
    label: 'Replace in Files',
    category: 'Search',
    targetId: 'search.show-replace',
  },
  {
    id: 'workbench.action.terminal.new',
    label: 'Create New Terminal',
    category: 'Terminal',
    targetId: 'terminal.new',
  },
  {
    id: 'workbench.action.createTerminalEditor',
    label: 'Create New Terminal (Editor Area)',
    category: 'Terminal',
    targetId: 'terminal.new',
  },
  {
    id: 'workbench.action.focusFirstEditorGroup',
    label: 'Focus First Editor Group',
    category: 'View',
    targetId: 'view.focus-first-group',
  },
  {
    id: 'workbench.action.focusSecondEditorGroup',
    label: 'Focus Second Editor Group',
    category: 'View',
    targetId: 'view.focus-group-2',
  },
  {
    id: 'workbench.action.focusThirdEditorGroup',
    label: 'Focus Third Editor Group',
    category: 'View',
    targetId: 'view.focus-group-3',
  },
  {
    id: 'workbench.action.focusFourthEditorGroup',
    label: 'Focus Fourth Editor Group',
    category: 'View',
    targetId: 'view.focus-group-4',
  },
  {
    id: 'workbench.action.focusFifthEditorGroup',
    label: 'Focus Fifth Editor Group',
    category: 'View',
    targetId: 'view.focus-group-5',
  },
  {
    id: 'workbench.action.focusSixthEditorGroup',
    label: 'Focus Sixth Editor Group',
    category: 'View',
    targetId: 'view.focus-group-6',
  },
  {
    id: 'workbench.action.focusSeventhEditorGroup',
    label: 'Focus Seventh Editor Group',
    category: 'View',
    targetId: 'view.focus-group-7',
  },
  {
    id: 'workbench.action.focusEighthEditorGroup',
    label: 'Focus Eighth Editor Group',
    category: 'View',
    targetId: 'view.focus-group-8',
  },
  {
    id: 'workbench.action.focusLastEditorGroup',
    label: 'Focus Last Editor Group',
    category: 'View',
    targetId: 'view.focus-last-group',
  },
  {
    id: 'workbench.action.nextEditor',
    label: 'Open Next Editor',
    category: 'View',
    targetId: 'window.next-editor-in-tab-order',
  },
  {
    id: 'workbench.action.previousEditor',
    label: 'Open Previous Editor',
    category: 'View',
    targetId: 'window.previous-editor-in-tab-order',
  },
  {
    id: 'workbench.action.navigateBack',
    label: 'Go Back',
    category: 'Go',
    targetId: 'window.navigate-back',
  },
  {
    id: 'workbench.action.navigateForward',
    label: 'Go Forward',
    category: 'Go',
    targetId: 'window.navigate-forward',
  },
  {
    id: 'workbench.action.openRecent',
    label: 'Open Recent...',
    category: 'File',
    targetId: 'palette.open',
  },
  {
    id: 'workbench.action.newWindow',
    label: 'New Window',
    category: 'File',
    targetId: 'window.new',
  },
  {
    id: 'workbench.action.closeWindow',
    label: 'Close Window',
    category: 'File',
    targetId: 'window.close',
  },
  {
    id: 'workbench.action.movePanelToSecondarySideBar',
    label: 'Move Panel to Secondary Side Bar',
    category: 'View',
    targetId: 'view.move-panel-to-secondary-sidebar',
  },
  { id: 'git.branch', label: 'Create Branch...', category: 'Git', targetId: 'git.branch-command' },
  {
    id: 'git.checkout',
    label: 'Checkout to...',
    category: 'Git',
    targetId: 'git.checkout-command',
  },
  { id: 'git.stash', label: 'Stash', category: 'Git', targetId: 'git.stash-command' },
  { id: 'git.merge', label: 'Merge Branch...', category: 'Git', targetId: 'git.merge-command' },
  {
    id: 'workbench.view.extensions',
    label: 'Show Extensions',
    category: 'View',
    targetId: 'general.extensions',
  },
  {
    id: 'workbench.action.files.openFolder',
    label: 'Open Folder...',
    category: 'File',
    targetId: 'file.open-folder',
  },
  {
    id: 'workbench.action.tasks.runTask',
    label: 'Run Task',
    category: 'Tasks',
    targetId: 'tasks.run',
  },
  {
    id: 'workbench.action.configureSnippets',
    label: 'Configure Snippets',
    category: 'Preferences',
    targetId: 'editor.configure-snippets',
  },
  {
    id: 'workbench.action.sync.configure',
    label: 'Settings Sync: Configure...',
    category: 'Preferences',
    targetId: 'general.sync-configure',
  },
  {
    id: 'workbench.action.checkForUpdates',
    label: 'Check for Updates...',
    category: 'Help',
    targetId: 'general.check-for-updates',
  },
  {
    id: 'workbench.action.showAllSymbols',
    label: 'Go to Symbol in Workspace...',
    category: 'Go',
    targetId: 'editor.show-all-symbols',
  },
  {
    // VS Code pin and unpin share Ctrl+K Shift+Enter; the Dockflow
    // target already toggles, so one alias covers both.
    id: 'workbench.action.pinEditor',
    label: 'Pin Editor',
    category: 'View',
    targetId: 'window.toggle-pin-tab',
  },
];

/** Aliases whose target is not a registered command id. The catalogue
 * header promises only real handlers are listed; the gate test feeds
 * this the registered-id set derived from the registration sites, so a
 * dangling alias (which would silently no-op in the palette) fails CI
 * instead of shipping. */
export function danglingAliasTargets(
  aliases: readonly CommandAlias[],
  registeredIds: ReadonlySet<string>,
): CommandAlias[] {
  return aliases.filter((alias) => !registeredIds.has(alias.targetId));
}

export function registerVscodeCommandAliases(): () => void {
  const disposers = VSCODE_COMMAND_ALIASES.map((alias) => registerCommandAlias(alias));
  return () => {
    for (const dispose of disposers) dispose();
  };
}
