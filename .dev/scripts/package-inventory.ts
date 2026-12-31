/**
 * Phase-0 package inventory for the strangler extraction
 * (.agents/plans/multipackage-workspace.md step 0, PLAN row 36):
 * every file under packages/client/src/ maps to exactly one target —
 * packages/client, packages/lib, packages/server, one of the 24
 * plugins/<name>, or resourcepacks/dockflow. Unmapped is a gate
 * failure, never a silent default: a new top-level domain segment
 * must be classified here in the same change that adds it, so the
 * extraction order and each plugin's file count stay measured
 * instead of guessed. No file moves here; this is the map the
 * moves are checked against.
 *
 * Usage: bun .dev/scripts/package-inventory.ts [--json]
 * Exit 1 when any file is unmapped.
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const PLUGIN_NAMES = [
  'document',
  'sheet',
  'slide',
  'image',
  'vector',
  '3d',
  'cad',
  'pcb',
  'music',
  'video',
  'forge',
  'git',
  'explorer',
  'code',
  'browser',
  'agent',
  'database',
  'diagram',
  'keychain',
  'remote',
  'preferences',
  'appearance',
  'layout',
  'terminal',
] as const;

export type PackageTarget =
  | 'packages/client'
  | 'packages/lib'
  | 'packages/server'
  | 'resourcepacks/dockflow'
  | `plugins/${(typeof PLUGIN_NAMES)[number]}`
  | 'unmapped';

/**
 * Domain segment (lib/<segment>, components/<segment>, panels file
 * stem) to plugin. Renames are the decided ones: blender -> 3d,
 * kicad -> pcb, illustrator -> vector, github -> forge,
 * flow -> diagram. PDF is a capability inside document, search
 * inside explorer, Problems folded into code.
 */
const DOMAIN_PLUGIN: Record<string, string> = {
  agent: 'agent',
  appearance: 'appearance',
  blender: '3d',
  browser: 'browser',
  cad: 'cad',
  code: 'code',
  database: 'database',
  debug: 'code',
  'plan-debug-tasks': 'code',
  'extension-configuration-defaults': 'code',
  'quick-open': 'explorer',
  'classify-github-sessions-error': 'forge',
  'resolve-github-connection-hostname': 'forge',
  'resolve-github-stored-hostname': 'forge',
  'validate-github-sessions-links': 'forge',
  'debug-adapter-protocol': 'code',
  'debug-adapter': 'code',
  'debug-breakpoints': 'code',
  'debug-commands': 'code',
  'debug-console': 'code',
  'debug-inline-values': 'code',
  'debug-disassembly': 'code',
  'debug-launch': 'code',
  'debug-watch': 'code',
  'debug-variables': 'code',
  'debug-view': 'code',
  'debug-process-picker': 'code',
  'debug-settings': 'code',
  'debug-memory': 'code',
  'debug-stepping': 'code',
  'debug-toolbar': 'code',
  'debug-source-map': 'code',
  'debug-loaded-sources': 'code',
  'debug-session': 'code',
  diagram: 'diagram',
  document: 'document',
  editor: 'code',
  file: 'explorer',
  flow: 'diagram',
  git: 'git',
  github: 'forge',
  illustrator: 'vector',
  image: 'image',
  keychain: 'keychain',
  kicad: 'pcb',
  layout: 'layout',
  lsp: 'code',
  markdown: 'document',
  mermaid: 'diagram',
  monaco: 'code',
  music: 'music',
  'native-update': 'remote',
  'node-trash': 'explorer',
  opensubtitles: 'video',
  outline: 'code',
  pdf: 'document',
  'readonly-editor': 'code',
  remote: 'remote',
  search: 'explorer',
  'service-keys': 'keychain',
  settings: 'preferences',
  sheet: 'sheet',
  slide: 'slide',
  snippets: 'code',
  'source-control': 'git',
  subtitle: 'video',
  symbols: 'code',
  tailscale: 'remote',
  tasks: 'code',
  terminal: 'terminal',
  'test-coverage': 'code',
  'test-assertion-diff': 'code',
  'test-results': 'code',
  video: 'video',
  vscode: 'code',
  'workbench-options': 'preferences',
  'workspace-search': 'explorer',
};

/** Panel file/dir name prefix to plugin (panel ids stay frozen). */
const PANEL_PLUGIN: Record<string, string> = {
  AgentPanel: 'agent',
  AppearancePanel: 'appearance',
  Blender: '3d',
  BrowserPanel: 'browser',
  Cad: 'cad',
  DatabasePanel: 'database',
  Diagram: 'diagram',
  Document: 'document',
  EditorPanel: 'code',
  FileExplorerPanel: 'explorer',
  FlowPanel: 'diagram',
  GitHubPanel: 'forge',
  GitPanel: 'git',
  IllustratorPanel: 'vector',
  ImagePanel: 'image',
  KeychainPanel: 'keychain',
  Kicad: 'pcb',
  LayoutEditorPanel: 'layout',
  MusicPanel: 'music',
  PdfPanel: 'document',
  ProblemsPanel: 'code',
  RemotePanel: 'remote',
  SearchEditorPanel: 'explorer',
  SettingsPanel: 'preferences',
  SheetPanel: 'sheet',
  SlidePanel: 'slide',
  TerminalPanel: 'terminal',
  VideoPanel: 'video',
  'document-': 'document',
  'terminal-panel': 'terminal',
  useBlender: '3d',
  useCad: 'cad',
};

/** Component directories that are shell/ui primitives: packages/lib. */
const LIB_COMPONENT_DIRS = new Set([
  'AuthControls',
  'PinnedApps',
  'ProfileStackEditor',
  'command-palette',
  'context-menu',
  'declarative-layout',
  'hairline',
  'panel-states',
  'react-bits',
  'shell-elements',
  'ui',
]);

/** Root component file name prefix to plugin; shell names are listed. */
const COMPONENT_NAME_PLUGIN: [string, string][] = [
  ['Editor', 'code'],
  ['FileTree', 'explorer'],
  ['GitHub', 'forge'],
  ['Host', 'remote'],
  ['Image', 'image'],
  ['LanguageServers', 'preferences'],
  ['Mcp', 'agent'],
  ['Music', 'music'],
  ['Remote', 'remote'],
  ['Repo', 'forge'],
  ['Search', 'explorer'],
  ['Settings', 'preferences'],
  ['SourceControl', 'git'],
  ['Ssh', 'remote'],
  ['Theme', 'appearance'],
  ['WorkspaceData', 'preferences'],
  ['WorkspaceSearch', 'explorer'],
];

/** lib/<segment> shell/shared segments owned by packages/lib. */
const LIB_SEGMENTS = new Set([
  'AGENTS.md',
  'accessibility',
  'account-epoch.ts',
  'account-menu',
  'account-mirror',
  'app-search-input-visible.ts',
  'apply-shell-layout.ts',
  'async-data-jobs',
  'auth-client.ts',
  'auth-form',
  'background-notifications',
  'backup',
  'brand-icons.ts',
  'build-monaco-theme.ts',
  'build-monaco-token-rules.ts',
  'build-monaco-widget-colors.ts',
  'caught-error',
  'clamp-edge-area-size.ts',
  'clipboard',
  'clipboard.ts',
  'close-socket-quietly.ts',
  'coach-marks',
  'color',
  'confirm',
  'context-bus-core.ts',
  'context-bus.ts',
  'context-chips',
  'context-menu-config.ts',
  'context-target.ts',
  'contrast',
  'create-prefetch-scheduler.ts',
  'declarative-layout',
  'dangerous-setting',
  'date-time',
  'dedupe-contribution-actions.ts',
  'deep-links',
  'default-pinned-panels.ts',
  'delight',
  'density',
  'detect-shell-kind.ts',
  'diff-hunks.ts',
  'disambiguated-tab-label.ts',
  'discoverability',
  'dock-preview',
  'dock-rail',
  'dock-recents',
  'document-types.ts',
  'drag',
  'feature-reachability',
  'feature-tips',
  'fetch-all-blender-pages.ts',
  'fetch-all-cad-pages.ts',
  'fetch-all-db-connection-pages.ts',
  'fetch-all-diagram-pages.ts',
  'fetch-all-host-pages.ts',
  'fetch-all-illustrator-pages.ts',
  'fetch-all-keyset-pages.ts',
  'fetch-all-music-playlist-pages.ts',
  'fetch-all-presentation-pages.ts',
  'fetch-all-sheet-pages.ts',
  'fetch-all-workspace-pages.ts',
  'font-picker',
  'form-errors',
  'form-recovery',
  'geometry-probe',
  'help',
  'help-search',
  'host-types.ts',
  'i18n-parity',
  'i18n-polish',
  'icon-size-token.ts',
  'icon-stroke-style.ts',
  'icon-theme.ts',
  'icon-token-for-class.ts',
  'import-migrate',
  'inline-ai-assist',
  'input-attributes',
  'invite-link',
  'is-binary-file-name.ts',
  'is-control-character.ts',
  'is-uuidv7.ts',
  'keybinding-conflict',
  'keybinding-when',
  'keybindings-json',
  'keybindings.ts',
  'layout',
  'layout.ts',
  'layout-direction',
  'layout-edit-forms.ts',
  'layout-history',
  'labs',
  'launchpad',
  'locale-text',
  'location',
  'location-switcher-icon-position.ts',
  'long-press',
  'measurement',
  'menu',
  'microcopy',
  'migrate-pinned-panels.ts',
  'migrate-setting-keys.ts',
  'migrate-theme-vars.ts',
  'motion-origin',
  'motion-preference',
  'motion-preference.ts',
  'mru-tabs.ts',
  'multi-step-flow',
  'notification-preferences',
  'notifications.ts',
  'number-format',
  'numeric-input',
  'omit-undefined.ts',
  'omnibar.ts',
  'optical-icon-stroke.ts',
  'os-notifications',
  'palette',
  'panel-history.ts',
  'panel-sidebar',
  'panel-states',
  'panel-ux',
  'paragraph-align-for-key-event.ts',
  'parental-pin-errors.ts',
  'parse-theme-var-number.ts',
  'parse-yaml.ts',
  'partition-toolbar-overflow.ts',
  'perf',
  'personalised-start',
  'pinned-hover',
  'pinned-placement.ts',
  'pinned-tabs.ts',
  'pixel-snap',
  'plugin-host.ts',
  'plugins',
  'plugins.generated.client.ts',
  'prefetch-policy.ts',
  'preview-tabs.ts',
  'profile-diff',
  'profile-import',
  'profile-picker',
  'profile-preview',
  'profile-sync',
  'profile-zip.ts',
  'progress',
  'prompt',
  'resolve-app-search-inputs.ts',
  'resolve-document-app-mode.ts',
  'resolve-preferred-language.ts',
  'resolve-status-item-detail.ts',
  'responsive',
  'resume-audio-context.ts',
  'sample-workspace',
  'sanitize-svg.ts',
  'save-queue',
  'save-state',
  'scroll',
  'send-key',
  'session',
  'session-expiry',
  'setting-key-aliases.ts',
  'settings',
  'settings-defaults.ts',
  'settings-history',
  'settings-intent-group.ts',
  'settings-save-queue.ts',
  'settings-schema.ts',
  'settings-search',
  'settings-surface.ts',
  'settings-validation.ts',
  'settings-values.ts',
  'settings.ts',
  'setup-checklist-remaining.ts',
  'shell-layout',
  'shell-layout-actions.ts',
  'shell-layout.ts',
  'shell-sidebar',
  'shortcut-chips',
  'shortcut-sheet',
  'sidebar-section-state',
  'smart-defaults',
  'snap-window-rect.ts',
  'sound-cues',
  'status-item-shed-class.ts',
  'status-items.ts',
  'stringify-yaml.ts',
  'surface-intro',
  'svg-preview-stroke-widths.ts',
  'switcher',
  'sync-conflict',
  'sync-status.ts',
  'tab-bar-visibility',
  'tab-sizing.ts',
  'theme-import',
  'theme-registry',
  'theme-registry.ts',
  'theme-schedule',
  'theme-stack',
  'theme-stack.ts',
  'theme-var-aliases.ts',
  'theme-var-usage-data',
  'theme-var-usage-data.ts',
  'theme.ts',
  'toast',
  'toolbar-button-label.ts',
  'toolbar-customisation',
  'toolbar-focus.ts',
  'toolbar.ts',
  'transient-motion.ts',
  'trash-retention',
  'trpc.ts',
  'trust',
  'typography',
  'ui-scale',
  'undo',
  'use-app-search-input.ts',
  'uuidv7-timestamp-ms.ts',
  'uuidv7.ts',
  'validate-host-draft.ts',
  'validate-watch-join-code.ts',
  'version-history',
  'wallpaper',
  'watch-reconnect-delay.ts',
  'watch.ts',
  'window-manager',
  'window-minimize',
  'window-resize-direction.ts',
  'window-title',
  'with-content-keys.ts',
]);

/** Root shell component files owned by packages/lib. */
const SHELL_COMPONENT_FILES = new Set([
  'AGENTS.md',
  'AccountErasure.tsx',
  'AnimatedIcon.tsx',
  'AppFooter.tsx',
  'AppSearchInput.tsx',
  'AppSidebar.tsx',
  'AuthControls.tsx',
  'ChunkedRows.tsx',
  'ClipboardButton.tsx',
  'ClipboardManager.tsx',
  'ClipboardSync.tsx',
  'CoachMarks.tsx',
  'ColorPicker.tsx',
  'CommandPalette.tsx',
  'ConfirmDialogHost.tsx',
  'ConnectionBanner.tsx',
  'ContextMenuEditor.tsx',
  'ContextProducers.tsx',
  'CustomSvgIcon.tsx',
  'DatePicker.tsx',
  'DeepLinkHost.tsx',
  'DockviewTab.tsx',
  'EdgeAreaEmptyHint.tsx',
  'EmptyWorkspace.tsx',
  'FeatureTipLine.tsx',
  'FormErrorSummary.tsx',
  'GeometryProbeOverlay.tsx',
  'GlobalContextMenu.tsx',
  'GlobalContextMenuHost.tsx',
  'GlobalToolbar.tsx',
  'GroupHeaderActions.tsx',
  'HelpCenterDialog.tsx',
  'ImportMigrateCard.tsx',
  'InlineAiAssist.tsx',
  'InviteAcceptDialog.tsx',
  'LanguageMenu.tsx',
  'LayoutControls.tsx',
  'LocationSwitcher.tsx',
  'MruSwitcher.tsx',
  'MultiStepProgress.tsx',
  'MultiStepSummary.tsx',
  'NativeUpdateCheck.tsx',
  'NumericInput.tsx',
  'Omnibar.tsx',
  'OnboardingProfilePicker.tsx',
  'PanelPickerItems.tsx',
  'PanelSidebar.tsx',
  'PanelStates.tsx',
  'PinnedApps.tsx',
  'ProfileDiffView.tsx',
  'ProfileStackEditor.tsx',
  'PromptDialogHost.tsx',
  'RelativeTime.tsx',
  'SampleWorkspaceCard.tsx',
  'SecondaryEmptyHints.tsx',
  'SessionExpiryWarning.tsx',
  'SessionsDialog.tsx',
  'SetupChecklist.tsx',
  'SetupStatusElement.tsx',
  'ShellEditPanel.tsx',
  'ShellLayout.tsx',
  'ShortcutChips.tsx',
  'ShortcutSheetDialog.tsx',
  'SidebarSection.tsx',
  'SurfaceIntro.tsx',
  'SyncStatusElement.tsx',
  'Tip.tsx',
  'TitleBar.tsx',
  'TruncatedText.tsx',
  'TwoFactorDialog.tsx',
  'WindowEdgeResizeHandles.tsx',
  'WindowModeIndicator.tsx',
  'WindowOverview.tsx',
  'WorkspaceInvites.tsx',
  'animated-icon-meanings.ts',
  'animated-icon-set.ts',
  'form-recovered-notice.tsx',
  'panel-icons.tsx',
  'profile-patch-undo.ts',
  'shell-edit-generated-forms.tsx',
  'shell-elements.tsx',
  'status-elements.tsx',
  'toolbar-items.tsx',
  'undo-toast.ts',
  'use-form-recovery.ts',
  'version-history-dialog.tsx',
]);

const pluginTarget = (name: string): PackageTarget => `plugins/${name}` as PackageTarget;

/** Longest domain key matching a segment exactly or as a `-` prefix. */
function domainPlugin(segment: string): string | undefined {
  const lower = segment.toLowerCase();
  let best: string | undefined;
  for (const key of Object.keys(DOMAIN_PLUGIN)) {
    if (lower === key || lower.startsWith(`${key}-`) || lower.startsWith(`${key}.`)) {
      if (best === undefined || key.length > best.length) best = key;
    }
  }
  return best === undefined ? undefined : DOMAIN_PLUGIN[best];
}

function classifyPanel(segment: string): PackageTarget {
  if (segment === 'AGENTS.md') return 'packages/client';
  let best: string | undefined;
  for (const key of Object.keys(PANEL_PLUGIN)) {
    if (segment.startsWith(key) && (best === undefined || key.length > best.length)) {
      best = key;
    }
  }
  if (best !== undefined) return pluginTarget(PANEL_PLUGIN[best] as string);
  const domain = domainPlugin(segment);
  if (domain !== undefined) return pluginTarget(domain);
  if (segment.startsWith('use-')) {
    const hookDomain = domainPlugin(segment.slice(4).split('-panel')[0] as string);
    if (hookDomain !== undefined) return pluginTarget(hookDomain);
  }
  return 'unmapped';
}

function classifyComponent(parts: string[]): PackageTarget {
  const segment = parts[1] as string;
  if (LIB_COMPONENT_DIRS.has(segment)) return 'packages/lib';
  const domain = domainPlugin(segment);
  if (domain !== undefined) return pluginTarget(domain);
  for (const [prefix, plugin] of COMPONENT_NAME_PLUGIN) {
    if (segment.startsWith(prefix)) return pluginTarget(plugin);
  }
  if (parts.length === 2 && SHELL_COMPONENT_FILES.has(segment)) return 'packages/lib';
  return 'unmapped';
}

function classifyLib(segment: string): PackageTarget {
  // The settings/theme/shell-layout engines live in lib; the
  // Appearance panel is a plugin (the layout editor extracted to
  // plugins/layout, its remaining client files are lib shims/shell).
  // Language/icon packs are resourcepack layers.
  if (segment.startsWith('theme-var-editor')) return pluginTarget('appearance');
  if (segment.startsWith('language-pack') || segment.startsWith('icon-pack')) {
    return 'resourcepacks/dockflow';
  }
  if (LIB_SEGMENTS.has(segment)) return 'packages/lib';
  const domain = domainPlugin(segment);
  if (domain !== undefined) return pluginTarget(domain);
  return 'unmapped';
}

/**
 * Classify one path relative to packages/client/src/ (POSIX
 * separators) to its extraction target.
 */
export function classifyClientFile(relativePath: string): PackageTarget {
  const parts = relativePath.split('/');
  const head = parts[0] as string;
  // db lives inside packages/server; i18n strings split per
  // resourcepack, starting with the dockflow pack.
  if (head === 'db') return 'packages/server';
  if (head === 'i18n') return 'resourcepacks/dockflow';
  if (parts.length === 1 || head === 'hooks' || head === 'store') return 'packages/client';
  if (head === 'panels') return classifyPanel(parts[1] as string);
  if (head === 'components') return classifyComponent(parts);
  if (head === 'lib') return classifyLib(parts[1] as string);
  return 'unmapped';
}

export interface PackageInventory {
  total: number;
  counts: Record<string, number>;
  unmapped: string[];
}

export function inventoryClientFiles(relativePaths: string[]): PackageInventory {
  const counts: Record<string, number> = {};
  const unmapped: string[] = [];
  for (const path of relativePaths) {
    const target = classifyClientFile(path);
    counts[target] = (counts[target] ?? 0) + 1;
    if (target === 'unmapped') unmapped.push(path);
  }
  return { total: relativePaths.length, counts, unmapped };
}

function walk(dir: string, prefix: string, out: string[]): void {
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    const relative = prefix === '' ? entry : `${prefix}/${entry}`;
    if (statSync(full).isDirectory()) walk(full, relative, out);
    else out.push(relative);
  }
}

export function inventoryClientTree(root: string): PackageInventory {
  const paths: string[] = [];
  walk(join(root, 'packages', 'client', 'src'), '', paths);
  return inventoryClientFiles(paths);
}

if (import.meta.main) {
  const root = join(import.meta.dirname, '..', '..');
  const inventory = inventoryClientTree(root);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(inventory, null, 2));
  } else {
    for (const target of Object.keys(inventory.counts).sort()) {
      console.log(`${inventory.counts[target]}\t${target}`);
    }
    console.log(`${inventory.total}\ttotal`);
    for (const path of inventory.unmapped) console.log(`unmapped\t${path}`);
  }
  if (inventory.unmapped.length > 0) process.exit(1);
}
