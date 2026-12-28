import { type CommandAlias, registerCommandAlias } from '@/lib/keybindings';

/**
 * VS Code command catalogue (parity §30): VS Code id/title/category as
 * alias data over existing Dockflow commands. Only commands with a real
 * Dockflow handler are listed — debug/tasks/extensions/editor-action
 * commands stay out until their handlers exist, never faked.
 *
 * Aliases carry no default binding: the VS Code keymap ships as profile
 * data (`keybindings.overrides` in .data/resourcepacks/vscode/profiles/vscode-keybindings.json), so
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
    targetId: 'panel.open.editor',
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
];

export function registerVscodeCommandAliases(): () => void {
  const disposers = VSCODE_COMMAND_ALIASES.map((alias) => registerCommandAlias(alias));
  return () => {
    for (const dispose of disposers) dispose();
  };
}
