/**
 * Stacking themes + profiles.
 *
 * A profile is a FOLDER of JSON documents:
 *   profiles/<id>/profile.yaml    manifest {id,label,description,stack}
 *   profiles/<id>/layout.yaml     {kind:'layout',  label, settings:{…}}
 *   profiles/<id>/color.yaml      {kind:'color',   label, settings:{…}}
 *   profiles/<id>/ui-icons.yaml   {kind:'ui-icons',label, settings:{…}}
 *   profiles/<id>/file-icons.yaml {kind:'file-icons',label,settings:{…}}
 *   profiles/<id>/context-menu.yaml {kind:'context-menu',label,settings:{'general.contextMenu':{…}}}
 *   profiles/<id>/keybindings.yaml  {kind:'keybindings',label,settings:{'keybindings.overrides':{…}}}
 *   profiles/<id>/video.yaml      {kind:'video', label, settings:{'video.*':…}}
 * A manifest may `extends` another profile: activation stacks the
 * parent's layers first, then the child's (docs/plans/
 * styling-profile-inheritance.md).
 * Built-ins ship as folders in the repo (imported below); user profiles
 * are the same folder shape stored in the settings record (localStorage +
 * Postgres per account) and mirrored to data/profiles/<userId>/<id>/ on
 * the server (src/server/profiles.ts). Import/export is folder or zip.
 *
 * Resolution: schema defaults -> theme stack layers (ordered, later
 * overrides earlier, per-key; appearance.themeVars merges per mode per
 * variable) -> user overrides. User tweaks are the diff between the
 * stored values and the last resolved stack snapshot (`base` in the
 * profile state), so built-ins are never mutated.
 *
 * Settings are per profile (docs/plans/settings-per-profile.md): the
 * profile state carries a settings snapshot per profile bucket, a
 * switch captures the outgoing profile's live values and restores the
 * incoming profile's, and tweaks never leak across profiles.
 * See docs/adr/0024-stacking-themes-profiles.md.
 */

import {
  EMPTY_CONTEXT_MENU_CONFIG,
  mergeContextMenuConfigs,
  parseContextMenuConfig,
} from '@/lib/context-menu-config';
import { DEFAULT_PINNED_PANELS } from '@/lib/default-pinned-panels';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { migrateThemeVars } from '@/lib/migrate-theme-vars';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { stringifyYaml } from '@/lib/stringify-yaml';
import type { ImportedTheme } from '@/lib/theme-import/imported-theme';
import { isLightHex } from '@/lib/theme-import/is-light-hex';
import { parseItermColors } from '@/lib/theme-import/parse-iterm-colors';
import { parseWindowsTerminalScheme } from '@/lib/theme-import/parse-windows-terminal-scheme';
import { parseWindowsTheme } from '@/lib/theme-import/parse-windows-theme';
import chatgptManifestYaml from '../../profiles/chatgpt/profile.yaml';
import claudeManifestYaml from '../../profiles/claude/profile.yaml';
import dockflowColorYaml from '../../profiles/dockflow/color.yaml';
import dockflowContextMenuYaml from '../../profiles/dockflow/context-menu.yaml';
import dockflowFileIconsYaml from '../../profiles/dockflow/file-icons.yaml';
import dockflowKeybindingsYaml from '../../profiles/dockflow/keybindings.yaml';
import dockflowLayoutYaml from '../../profiles/dockflow/layout.yaml';
import dockflowManifestYaml from '../../profiles/dockflow/profile.yaml';
import dockflowUiIconsYaml from '../../profiles/dockflow/ui-icons.yaml';
import dockflowVideoYaml from '../../profiles/dockflow/video.yaml';
import macosManifestYaml from '../../profiles/macos/profile.yaml';
import vscodeManifestYaml from '../../profiles/vscode/profile.yaml';
import windowsManifestYaml from '../../profiles/windows/profile.yaml';
import windowsXpManifestYaml from '../../profiles/windows-xp/profile.yaml';

const chatgptManifest = parseYaml(chatgptManifestYaml);
const claudeManifest = parseYaml(claudeManifestYaml);
const dockflowColor = parseYaml(dockflowColorYaml);
const dockflowContextMenu = parseYaml(dockflowContextMenuYaml);
const dockflowFileIcons = parseYaml(dockflowFileIconsYaml);
const dockflowKeybindings = parseYaml(dockflowKeybindingsYaml);
const dockflowLayout = parseYaml(dockflowLayoutYaml);
const dockflowManifest = parseYaml(dockflowManifestYaml);
const dockflowUiIcons = parseYaml(dockflowUiIconsYaml);
const dockflowVideo = parseYaml(dockflowVideoYaml);
const macosManifest = parseYaml(macosManifestYaml);
const vscodeManifest = parseYaml(vscodeManifestYaml);
const windowsManifest = parseYaml(windowsManifestYaml);
const windowsXpManifest = parseYaml(windowsXpManifestYaml);

export type ThemeLayerKind =
  'layout' | 'color' | 'ui-icons' | 'file-icons' | 'context-menu' | 'keybindings' | 'video';
export const THEME_LAYER_KINDS: ThemeLayerKind[] = [
  'layout',
  'color',
  'ui-icons',
  'file-icons',
  'context-menu',
  'keybindings',
  'video',
];

export interface ThemeLayerDoc {
  kind: ThemeLayerKind;
  label: string;
  settings: Record<string, unknown>;
}

export interface ProfileManifest {
  id: string;
  label: string;
  /** Parent profile id: its layers stack first, this profile overrides. */
  extends?: string | undefined;
  description?: string | undefined;
  /** Layer file names in stack order, e.g. ['layout','color',…]. */
  stack: ThemeLayerKind[];
}

/** One profile folder, in memory / in the settings record / in a zip. */
export interface ProfileFolder {
  manifest: ProfileManifest;
  layers: Partial<Record<ThemeLayerKind, ThemeLayerDoc>>;
  builtin?: boolean;
}

/** One entry in the active stack. `profileId` + `kind` identify the layer. */
export interface StackLayerRef {
  profileId: string;
  kind: ThemeLayerKind;
  enabled: boolean;
}

/**
 * One profile's settings snapshot: schema keys differing from schema
 * defaults, plus every non-schema extra present in the live record.
 * See docs/plans/settings-per-profile.md.
 */
export type ProfileSettingsSnapshot = Record<string, unknown>;

/** Bucket id for the custom / cleared stack (no active profile). */
export const NO_PROFILE_BUCKET = '__no_profile__';

export interface ProfileState {
  activeProfileId: string | null;
  stack: StackLayerRef[];
  userProfiles: ProfileFolder[];
  /** Resolved stack snapshot for managed keys (user layer = diff vs this). */
  base: Record<string, unknown>;
  /** Per-profile settings snapshots, keyed by profile id / NO_PROFILE_BUCKET. */
  settingsByProfile: Record<string, ProfileSettingsSnapshot>;
}

export const EMPTY_PROFILE_STATE: ProfileState = {
  activeProfileId: null,
  stack: [],
  userProfiles: [],
  base: {},
  settingsByProfile: {},
};

const folder = (
  manifest: unknown,
  layout: unknown,
  color: unknown,
  uiIcons: unknown,
  fileIcons: unknown,
  contextMenu: unknown,
  keybindings: unknown,
  video: unknown,
): ProfileFolder => ({
  manifest: manifest as ProfileManifest,
  layers: {
    layout: layout as ThemeLayerDoc,
    color: color as ThemeLayerDoc,
    'ui-icons': uiIcons as ThemeLayerDoc,
    'file-icons': fileIcons as ThemeLayerDoc,
    'context-menu': contextMenu as ThemeLayerDoc,
    keybindings: keybindings as ThemeLayerDoc,
    video: video as ThemeLayerDoc,
  },
  builtin: true,
});

export const BUILTIN_PROFILES: ProfileFolder[] = [
  folder(
    dockflowManifest,
    dockflowLayout,
    dockflowColor,
    dockflowUiIcons,
    dockflowFileIcons,
    dockflowContextMenu,
    dockflowKeybindings,
    dockflowVideo,
  ),
  // Non-default profiles ship manifests only in the initial chunk; their
  // layer documents lazy-load via ensureBuiltinProfile (perf budget).
  // Stored live values already carry the resolved look, so a stack that
  // references an unloaded profile renders correctly before it arrives;
  // applySettings re-resolves once loaded.
  { manifest: vscodeManifest as ProfileManifest, layers: {}, builtin: true },
  { manifest: claudeManifest as ProfileManifest, layers: {}, builtin: true },
  { manifest: chatgptManifest as ProfileManifest, layers: {}, builtin: true },
  { manifest: macosManifest as ProfileManifest, layers: {}, builtin: true },
  { manifest: windowsManifest as ProfileManifest, layers: {}, builtin: true },
  { manifest: windowsXpManifest as ProfileManifest, layers: {}, builtin: true },
];

const builtinLayerLoaders: Record<
  string,
  () => Promise<Partial<Record<ThemeLayerKind, ThemeLayerDoc>>>
> = {
  vscode: async () => ({
    layout: parseYaml(
      (await import('../../profiles/vscode/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../profiles/vscode/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../profiles/vscode/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../profiles/vscode/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../profiles/vscode/context-menu.yaml')).default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../profiles/vscode/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../profiles/vscode/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  claude: async () => ({
    layout: parseYaml(
      (await import('../../profiles/claude/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../profiles/claude/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../profiles/claude/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../profiles/claude/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../profiles/claude/context-menu.yaml')).default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../profiles/claude/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../profiles/claude/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  chatgpt: async () => ({
    layout: parseYaml(
      (await import('../../profiles/chatgpt/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../profiles/chatgpt/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../profiles/chatgpt/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../profiles/chatgpt/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../profiles/chatgpt/context-menu.yaml')).default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../profiles/chatgpt/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../profiles/chatgpt/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  macos: async () => ({
    layout: parseYaml(
      (await import('../../profiles/macos/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../profiles/macos/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../profiles/macos/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../profiles/macos/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../profiles/macos/context-menu.yaml')).default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../profiles/macos/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../profiles/macos/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  windows: async () => ({
    layout: parseYaml(
      (await import('../../profiles/windows/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../profiles/windows/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../profiles/windows/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../profiles/windows/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../profiles/windows/context-menu.yaml')).default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../profiles/windows/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../profiles/windows/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  'windows-xp': async () => ({
    layout: parseYaml(
      (await import('../../profiles/windows-xp/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../profiles/windows-xp/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../profiles/windows-xp/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../profiles/windows-xp/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../profiles/windows-xp/context-menu.yaml')).default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../profiles/windows-xp/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../profiles/windows-xp/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
};

const builtinLoadPromises = new Map<string, Promise<boolean>>();

export function builtinProfileLoaded(id: string): boolean {
  const profile = BUILTIN_PROFILES.find((p) => p.manifest.id === id);
  return !profile || Object.keys(profile.layers).length > 0;
}

/** Load a built-in profile's layer documents. Resolves true when this
 * call loaded them (false when already loaded / not a lazy built-in). */
export function ensureBuiltinProfile(id: string): Promise<boolean> {
  const loader = builtinLayerLoaders[id];
  if (!loader || builtinProfileLoaded(id)) return Promise.resolve(false);
  let promise = builtinLoadPromises.get(id);
  if (!promise) {
    promise = loader().then(
      (layers) => {
        const profile = BUILTIN_PROFILES.find((p) => p.manifest.id === id);
        if (profile) profile.layers = layers;
        return true;
      },
      (error: unknown) => {
        // A failed load (e.g. a malformed layer document) must not be
        // cached forever: evict so the next activation retries.
        builtinLoadPromises.delete(id);
        throw error;
      },
    );
    builtinLoadPromises.set(id, promise);
  }
  return promise;
}

/** Load every lazy built-in referenced by a stack. True if any loaded. */
export async function ensureStackProfiles(state: ProfileState): Promise<boolean> {
  const ids = [...new Set(state.stack.map((ref) => ref.profileId))];
  const results = await Promise.all(ids.map((id) => ensureBuiltinProfile(id)));
  return results.some(Boolean);
}

/**
 * Settings keys a theme layer may set (and the user layer is diffed on).
 * Anything else in a layer document is ignored, so an imported profile
 * cannot smuggle arbitrary settings (language, chat model, …).
 */
/** Video preference keys (settings.yaml "video" section) are theme-managed
 * so a profile's video.json layer can set them (parity §17). */
const VIDEO_MANAGED_KEYS: string[] = Object.keys(SETTING_DEFAULTS).filter((key) =>
  key.startsWith('video.'),
);

export const THEME_MANAGED_KEYS: readonly string[] = [
  // layout
  'appearance.density',
  'appearance.densityChrome',
  'appearance.densityLists',
  'appearance.densityForms',
  'appearance.densityChat',
  'appearance.densitySidebar',
  'appearance.densityTitlebar',
  'appearance.densityStatusbar',
  'appearance.densityMain',
  'appearance.touchMode',
  'appearance.fontSize',
  'appearance.uiScale',
  'appearance.sidebarCollapsed',
  'appearance.sidebarPosition',
  'appearance.sidebarWidth',
  'appearance.tabDisplay',
  'appearance.tabCloseVisibility',
  'appearance.toastPosition',
  'appearance.toastDuration',
  'appearance.tabStyle',
  'appearance.highlightStyle',
  'appearance.dropTargetStyle',
  'appearance.menuMotion',
  'appearance.dialogMotion',
  'appearance.toastMotion',
  'general.pinnedDockAttention',
  'appearance.windowMinimizeEffect',
  'general.pinnedDockMinimizeIntoIcon',
  'appearance.tabPlusAlignment',
  'appearance.tabBarPosition',
  'appearance.titlebarPlacement',
  'appearance.statusbarPlacement',
  'appearance.mainCorners',
  'appearance.floatingCorners',
  'appearance.windowControls',
  'appearance.tooltipsEnabled',
  'appearance.tooltipDelay',
  'general.omnibarLocation',
  'general.locationSwitcherIconPosition',
  'general.explorerOpenEditors',
  'general.explorerOutline',
  'general.explorerTimeline',
  'general.omnibarBackdropStyle',
  'general.omnibarBackdropBlur',
  'general.omnibarBackdropColor',
  'general.omnibarBackdropOpacity',
  'general.secondaryPanelEnabled',
  'general.secondaryPanelLocation',
  'general.tilingLayout',
  'general.windowFocusMode',
  'general.windowAutoRaiseDelayMs',
  'general.windowGap',
  'general.mainStackRatio',
  'general.windowSnapEnabled',
  'general.secondaryPanelToggleLocation',
  'general.secondarySidebarEnabled',
  'general.secondarySidebarSide',
  'general.secondarySidebarWidth',
  'general.secondarySidebarToggleLocation',
  'general.settingsButtonLocation',
  'general.languageMenuLocation',
  'general.shellLayout',
  'general.toolbarLabels',
  'general.appVersionFormat',
  'general.panelToolbar',
  'general.centeredLayout',
  'general.centeredLayoutWidth',
  'general.zenCenterLayout',
  'general.zenHideLineNumbers',
  'general.zenFullScreen',
  'general.zenRestore',
  'general.zenSilentNotifications',
  'general.notificationsDoNotDisturb',
  'general.hiddenStatusItems',
  'general.startPanel',
  'chat.composerLayout',
  'chat.messageAlignment',
  'general.pinnedPanels',
  'general.pinnedPlacement',
  'general.activityBarSide',
  'general.activityBarAlign',
  'general.activityBarStartButton',
  'general.soundEnabled',
  'general.soundVolume',
  'general.pinnedDockPosition',
  'general.pinnedDockAlign',
  'general.pinnedDockOffset',
  'general.pinnedDockSize',
  'general.pinnedDockMagnification',
  'general.pinnedDockMagnificationScale',
  'general.pinnedDockMagnificationFalloff',
  'general.pinnedDockAutoHide',
  'general.pinnedDockAutoHideRevealDelay',
  'general.pinnedDockAutoHideHideDelay',
  'general.railOverflow',
  'general.pinnedDockShowLabels',
  'general.pinnedDockRunningIndicator',
  'general.pinnedDockShowRecents',
  'general.pinnedDockRecentsCount',
  'general.pinnedDockSeparator',
  'general.pinnedDockShowSettings',
  'general.pinnedHoverPreview',
  'general.pinnedHoverDelay',
  'general.activityBarLabels',
  'editor.fontSize',
  'editor.tabSize',
  'editor.insertSpaces',
  'editor.minimap',
  'editor.previewTabs',
  'editor.previewTabItalic',
  'editor.pinnedTabSizing',
  'editor.tabSizing',
  'editor.wrapTabs',
  'editor.tabHeight',
  // editor behaviour/appearance (VS Code slice 9 settings data; the
  // full list is EDITOR_SETTING_KEYS in lib/editor-options)
  'editor.fontFamily',
  'editor.fontLigatures',
  'editor.lineHeight',
  'editor.detectIndentation',
  'editor.smoothScrolling',
  'editor.scrollBeyondLastLine',
  'editor.renderWhitespace',
  'editor.renderControlCharacters',
  'editor.bracketPairColorization',
  'editor.guidesIndentation',
  'editor.guidesBracketPairs',
  'editor.stickyScroll',
  'editor.inlayHints',
  'editor.codeLens',
  'editor.hoverDelay',
  'editor.parameterHints',
  'editor.quickSuggestions',
  'editor.suggestShowSnippets',
  'editor.folding',
  'editor.showFoldingControls',
  'editor.links',
  'editor.colorDecorators',
  'editor.occurrencesHighlight',
  'editor.selectionHighlight',
  'editor.matchBrackets',
  'editor.formatOnType',
  'editor.formatOnPaste',
  'editor.cursorStyle',
  'editor.cursorBlinking',
  'breadcrumbs.enabled',
  'editor.cursorSmoothCaretAnimation',
  'editor.unicodeHighlightAmbiguous',
  'editor.minimapRenderCharacters',
  'editor.minimapMaxColumn',
  'editor.minimapAutohide',
  'editor.guidesHighlightActiveIndentation',
  'editor.accessibilitySupport',
  'editor.screenReaderAnnounceInlineSuggestion',
  'editor.inlineSuggestEnabled',
  'editor.mouseWheelZoom',
  'editor.fastScrollSensitivity',
  'editor.multiCursorModifier',
  'editor.findSeedSearchStringFromSelection',
  'editor.findAutoFindInSelection',
  'editor.wordWrap',
  'editor.wordWrapColumn',
  'editor.wrappingIndent',
  'editor.lineNumbers',
  'editor.glyphMargin',
  'editor.overviewRuler',
  'editor.renderLineHighlight',
  'editor.cursorWidth',
  'editor.minimapSide',
  'editor.minimapScale',
  'editor.minimapShowSlider',
  'editor.unicodeHighlightInvisible',
  'editor.guidesBracketPairsHorizontal',
  'editor.scrollBeyondLastColumn',
  'editor.dragAndDrop',
  // workbench/window/files/explorer/search/git/terminal (VS Code slice 9
  // settings data; the full list is WORKSPACE_SETTING_KEYS in
  // lib/workbench-options)
  'workbench.treeIndent',
  'workbench.treeRenderIndentGuides',
  'workbench.fontAliasing',
  'workbench.editorLabelFormat',
  'window.title',
  'window.autoDetectColorScheme',
  'window.menuBarVisibility',
  'window.commandCenter',
  'workbench.statusBarVisible',
  'workbench.treeExpandMode',
  'workbench.listHorizontalScrolling',
  'workbench.activityBarCompact',
  'workbench.listKeyboardNavigation',
  'workbench.secondarySideBarDefaultVisibility',
  'workbench.viewAlwaysShowHeaderActions',
  'chat.commandCenterEnabled',
  'window.customTitleBarVisibility',
  'window.titleBarStyle',
  'workbench.editorShowTabs',
  'workbench.editorActionsLocation',
  'workbench.productIconTheme',
  'workbench.walkthroughsOpenOnInstall',
  'workbench.panelAlignment',
  'files.autoSave',
  'files.autoSaveDelay',
  'files.trimTrailingWhitespace',
  'files.insertFinalNewline',
  'files.eol',
  'files.exclude',
  'files.associations',
  'files.encoding',
  'files.hotExit',
  'files.watcherExclude',
  'explorer.sortOrder',
  'explorer.confirmDelete',
  'explorer.confirmDragAndDrop',
  'explorer.compactFolders',
  'explorer.fileNesting.enabled',
  'explorer.fileNesting.patterns',
  'explorer.autoReveal',
  'explorer.openEditorsVisible',
  'explorer.decorationsBadges',
  'explorer.decorationsColors',
  'explorer.incrementalNaming',
  'search.maxResults',
  'search.exclude',
  'search.useIgnoreFiles',
  'search.followSymlinks',
  'search.smartCase',
  'search.seedOnFocus',
  'search.searchEditor.defaultNumberOfContextLines',
  'git.enableSmartCommit',
  'git.decorationsEnabled',
  'git.confirmSync',
  'git.autofetch',
  'git.autofetchPeriod',
  'git.blameEditorDecorationEnabled',
  'terminal.fontFamily',
  'terminal.copyOnSelection',
  'terminal.profiles',
  'terminal.defaultProfile',
  'terminal.shellIntegration',
  'terminal.integrated.tabs.enabled',
  'terminal.fontSize',
  // color
  'appearance.theme',
  'appearance.accentColor',
  'appearance.accentPreset',
  'appearance.fontSizeFloor',
  'appearance.themeVars',
  // icons
  'appearance.animateIcons',
  'appearance.motion',
  'appearance.material',
  'appearance.reduceTransparency',
  'appearance.increaseContrast',
  'appearance.uiIconPack',
  'appearance.fileIconPack',
  'appearance.uiIconColorMode',
  'appearance.fileIconColorMode',
  'appearance.uiIconTint',
  'appearance.fileIconTint',
  'appearance.iconSize',
  'appearance.iconStrokeWidth',
  'appearance.panelIconMappings',
  'appearance.fileIconMappings',
  'appearance.customIcons',
  // context menu customization (context-menu.yaml layer)
  'general.contextMenu',
  // keybinding overrides + when-clauses (keybindings.json layer,
  // merged per command)
  'keybindings.overrides',
  'keybindings.whenClauses',
  // video preferences (video.json layer)
  ...VIDEO_MANAGED_KEYS,
];
const MANAGED = new Set(THEME_MANAGED_KEYS);

/** Schema defaults: the diff baseline before any stack was ever applied. */
export const SCHEMA_DEFAULTS: Record<string, unknown> = SETTING_DEFAULTS;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Keybinding layer value: bounded {commandId: binding} string map. */
export function parseKeybindingOverrides(raw: unknown): Record<string, string> {
  return parseCommandStringMap(raw, 64);
}

/** When-clause layer value: bounded {commandId: expression} string map. */
export function parseKeybindingWhenClauses(raw: unknown): Record<string, string> {
  return parseCommandStringMap(raw, 256);
}

function parseCommandStringMap(raw: unknown, maxValueLength: number): Record<string, string> {
  const overrides: Record<string, string> = {};
  if (!isRecord(raw)) return overrides;
  for (const [commandId, value] of Object.entries(raw)) {
    if (Object.keys(overrides).length >= 512) break;
    if (commandId.length > 128 || typeof value !== 'string' || value.length > maxValueLength) {
      continue;
    }
    overrides[commandId] = value;
  }
  return overrides;
}

function parseLayerDoc(raw: unknown, kind: ThemeLayerKind): ThemeLayerDoc | null {
  if (!isRecord(raw) || !isRecord(raw.settings)) return null;
  const settings: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(migrateSettingKeys(raw.settings))) {
    if (!MANAGED.has(key)) continue;
    settings[key] =
      key === 'keybindings.overrides'
        ? parseKeybindingOverrides(value)
        : key === 'keybindings.whenClauses'
          ? parseKeybindingWhenClauses(value)
          : value;
  }
  return {
    kind,
    label: typeof raw.label === 'string' && raw.label ? raw.label : kind,
    settings,
  };
}

export function parseProfileFolder(raw: unknown): ProfileFolder | null {
  if (!isRecord(raw) || !isRecord(raw.manifest) || !isRecord(raw.layers)) return null;
  const id = typeof raw.manifest.id === 'string' ? raw.manifest.id.trim() : '';
  if (!/^[a-z0-9][a-z0-9-_]*$/i.test(id)) return null;
  const layers: ProfileFolder['layers'] = {};
  for (const kind of THEME_LAYER_KINDS) {
    const doc = parseLayerDoc(raw.layers[kind], kind);
    if (doc) layers[kind] = doc;
  }
  // A repeated kind would apply the same layer twice; keep first wins.
  const stack = Array.isArray(raw.manifest.stack)
    ? [
        ...new Set(
          raw.manifest.stack.filter((k): k is ThemeLayerKind =>
            THEME_LAYER_KINDS.includes(k as ThemeLayerKind),
          ),
        ),
      ]
    : THEME_LAYER_KINDS.filter((kind) => layers[kind]);
  const parent = typeof raw.manifest.extends === 'string' ? raw.manifest.extends.trim() : '';
  return {
    manifest: {
      id,
      label: typeof raw.manifest.label === 'string' && raw.manifest.label ? raw.manifest.label : id,
      description:
        typeof raw.manifest.description === 'string' ? raw.manifest.description : undefined,
      extends: /^[a-z0-9][a-z0-9-_]*$/i.test(parent) && parent !== id ? parent : undefined,
      stack: stack.length > 0 ? stack : THEME_LAYER_KINDS.filter((kind) => layers[kind]),
    },
    layers,
  };
}

export function parseProfileState(raw: unknown): ProfileState {
  if (!isRecord(raw)) return EMPTY_PROFILE_STATE;
  const parsedProfiles = Array.isArray(raw.userProfiles)
    ? raw.userProfiles
        .map(parseProfileFolder)
        .filter((entry): entry is ProfileFolder => entry !== null)
    : [];
  // Duplicate ids: first wins, matching findProfile, so a later copy
  // cannot shadow the profile the stack already resolved against.
  const seenProfileIds = new Set<string>();
  const userProfiles = parsedProfiles.filter((profile) => {
    if (seenProfileIds.has(profile.manifest.id)) return false;
    seenProfileIds.add(profile.manifest.id);
    return true;
  });
  const parsedStack = Array.isArray(raw.stack)
    ? raw.stack.flatMap((entry): StackLayerRef[] => {
        if (!isRecord(entry)) return [];
        if (typeof entry.profileId !== 'string') return [];
        if (!THEME_LAYER_KINDS.includes(entry.kind as ThemeLayerKind)) return [];
        return [
          {
            profileId: entry.profileId,
            kind: entry.kind as ThemeLayerKind,
            enabled: entry.enabled !== false,
          },
        ];
      })
    : [];
  // The same layer twice in the stack would merge twice (context-menu
  // custom actions can duplicate); first ref wins.
  const seenRefs = new Set<string>();
  const stack = parsedStack.filter((ref) => {
    const key = `${ref.profileId}\0${ref.kind}`;
    if (seenRefs.has(key)) return false;
    seenRefs.add(key);
    return true;
  });
  const settingsByProfile: Record<string, ProfileSettingsSnapshot> = {};
  if (isRecord(raw.settingsByProfile)) {
    for (const [bucket, snapshot] of Object.entries(raw.settingsByProfile)) {
      if (bucket !== NO_PROFILE_BUCKET && !/^[a-z0-9][a-z0-9-_]*$/i.test(bucket)) continue;
      if (!isRecord(snapshot)) continue;
      const clean: ProfileSettingsSnapshot = {};
      for (const [key, value] of Object.entries(migrateSettingKeys(snapshot))) {
        if (key !== 'appearance.profileState' && value !== undefined) clean[key] = value;
      }
      settingsByProfile[bucket] = clean;
    }
  }
  return {
    activeProfileId: typeof raw.activeProfileId === 'string' ? raw.activeProfileId : null,
    stack,
    userProfiles,
    base: isRecord(raw.base) ? migrateSettingKeys(raw.base) : {},
    settingsByProfile,
  };
}

export function allProfiles(state: ProfileState): ProfileFolder[] {
  const userIds = new Set(state.userProfiles.map((profile) => profile.manifest.id));
  return [
    ...BUILTIN_PROFILES.filter((profile) => !userIds.has(profile.manifest.id)),
    ...state.userProfiles,
  ];
}

export function findProfile(state: ProfileState, id: string): ProfileFolder | null {
  return allProfiles(state).find((profile) => profile.manifest.id === id) ?? null;
}

/**
 * Inheritance chain for a profile, root first: each `extends` parent
 * resolves before its child. Cycle-safe (a revisited id stops the
 * walk), a missing parent stops it too, depth capped at 8.
 */
export function profileChain(state: ProfileState, profileId: string): ProfileFolder[] {
  const chain: ProfileFolder[] = [];
  const visited = new Set<string>();
  let current: string | undefined = profileId;
  while (current && !visited.has(current) && chain.length < 8) {
    visited.add(current);
    const profile = findProfile(state, current);
    if (!profile) break;
    chain.unshift(profile);
    current = profile.manifest.extends;
  }
  return chain;
}

/**
 * Activation stack for a profile: every chain profile's layers in
 * manifest order, root first, so the child overrides the parent per
 * key. Lazy built-ins contribute refs before their documents load
 * (ensureStackProfiles loads by stack id and re-resolves); a user
 * profile layer with no document contributes nothing.
 */
export function expandedProfileStack(state: ProfileState, profileId: string): StackLayerRef[] {
  return profileChain(state, profileId).flatMap((profile) =>
    profile.manifest.stack
      .filter((kind) => profile.layers[kind] || profile.builtin)
      .map((kind) => ({ profileId: profile.manifest.id, kind, enabled: true })),
  );
}

/** Merge one layer's settings into an accumulator (per-key, themeVars deep). */
function mergeLayerSettings(
  target: Record<string, unknown>,
  settings: Record<string, unknown>,
): void {
  for (const [key, value] of Object.entries(settings)) {
    if (!MANAGED.has(key)) continue;
    if (key === 'appearance.themeVars' && isRecord(value)) {
      const current = isRecord(target[key]) ? target[key] : {};
      const merged: Record<string, unknown> = { ...current };
      for (const mode of ['dark', 'light'] as const) {
        if (isRecord(value[mode])) {
          const vars: Record<string, string> = {};
          for (const source of [current[mode], value[mode]]) {
            if (!isRecord(source)) continue;
            for (const [name, entry] of Object.entries(source)) {
              if (typeof entry === 'string') vars[name] = entry;
            }
          }
          merged[mode] = migrateThemeVars(vars);
        }
      }
      if (typeof value.preset === 'string') merged.preset = value.preset;
      target[key] = merged;
    } else if (key === 'general.contextMenu' && isRecord(value)) {
      target[key] = mergeContextMenuConfigs(
        parseContextMenuConfig(target[key]),
        parseContextMenuConfig(value),
      );
    } else if (key === 'keybindings.overrides' || key === 'keybindings.whenClauses') {
      const parse =
        key === 'keybindings.overrides' ? parseKeybindingOverrides : parseKeybindingWhenClauses;
      target[key] = { ...parse(target[key]), ...parse(value) };
    } else if (
      (key === 'appearance.panelIconMappings' || key === 'appearance.fileIconMappings') &&
      isRecord(value)
    ) {
      target[key] = { ...(isRecord(target[key]) ? target[key] : {}), ...value };
    } else {
      target[key] = value;
    }
  }
}

/** Resolve the enabled stack layers, in order, into one settings patch. */
export function resolveStack(state: ProfileState): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};
  for (const ref of state.stack) {
    if (!ref.enabled) continue;
    const doc = findProfile(state, ref.profileId)?.layers[ref.kind];
    if (doc) mergeLayerSettings(resolved, doc.settings);
  }
  return resolved;
}

const sameValue = (a: unknown, b: unknown): boolean =>
  Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);

/** User layer: managed keys in `values` that differ from the stack base. */
export function userOverrides(
  values: Record<string, unknown>,
  base: Record<string, unknown>,
): Record<string, unknown> {
  const overrides: Record<string, unknown> = {};
  for (const key of THEME_MANAGED_KEYS) {
    if (!(key in values)) continue;
    if (key === 'appearance.themeVars' && isRecord(values[key])) {
      // Per-variable diff so a user colour tweak survives a profile switch
      // without pinning the whole previous colour theme.
      const baseVars = isRecord(base[key]) ? base[key] : {};
      const diff: Record<string, unknown> = {};
      for (const mode of ['dark', 'light'] as const) {
        const mine = isRecord(values[key][mode]) ? values[key][mode] : {};
        const theirs = isRecord(baseVars[mode]) ? baseVars[mode] : {};
        const modeDiff = Object.fromEntries(
          Object.entries(mine).filter(([name, value]) => !sameValue(value, theirs[name])),
        );
        if (Object.keys(modeDiff).length > 0) diff[mode] = modeDiff;
      }
      // A preset-only tweak is a user override too; without this it
      // vanished on the next stack edit.
      if (typeof values[key].preset === 'string' && values[key].preset !== baseVars.preset) {
        diff.preset = values[key].preset;
      }
      if (Object.keys(diff).length > 0) overrides[key] = diff;
      continue;
    }
    if (key === 'keybindings.overrides' || key === 'keybindings.whenClauses') {
      // Per-command diff, like themeVars: a rebind / when-clause edit
      // survives stack edits without pinning the profile's other
      // bindings; deleting a stack-bound command from the live record
      // diffs as an unbind / cleared clause.
      const parse =
        key === 'keybindings.overrides' ? parseKeybindingOverrides : parseKeybindingWhenClauses;
      const mine = parse(values[key]);
      const theirs = parse(base[key]);
      const diff: Record<string, string> = {};
      for (const [commandId, binding] of Object.entries(mine)) {
        if (binding !== theirs[commandId]) diff[commandId] = binding;
      }
      for (const commandId of Object.keys(theirs)) {
        if (!(commandId in mine)) diff[commandId] = '';
      }
      if (Object.keys(diff).length > 0) overrides[key] = diff;
      continue;
    }
    const baseline = key in base ? base[key] : SCHEMA_DEFAULTS[key];
    if (!sameValue(values[key], baseline)) overrides[key] = values[key];
  }
  return overrides;
}

/** Bucket a profile state's live settings belong to. */
export function settingsBucketId(activeProfileId: string | null): string {
  return activeProfileId ?? NO_PROFILE_BUCKET;
}

/** Keys that live outside every profile bucket (profile meta + markers). */
const PROFILE_META_KEYS = new Set([
  'appearance.profileState',
  'general.pinnedPanelsDocumentMigrated',
  // Colour-scheme auto-detect + preferred themes describe which
  // profile to be in, so they live outside every bucket: capturing
  // them per profile would lose them on the switch they trigger
  // (docs/plans/vscode-panel-preferred-themes.md).
  'window.autoDetectColorScheme',
  'workbench.preferredDarkColorTheme',
  'workbench.preferredLightColorTheme',
]);

/**
 * Empty defaults for non-schema extras, applied on a profile switch
 * before the stack and the target snapshot, so a key the target
 * profile never set cannot leak in from the outgoing profile.
 */
export const PROFILE_EXTRA_DEFAULTS: Record<string, unknown> = {
  'general.pinnedPanels': [...DEFAULT_PINNED_PANELS],
  'general.shellLayout': null,
  'general.contextMenu': EMPTY_CONTEXT_MENU_CONFIG,
  'keybindings.overrides': {},
  'keybindings.whenClauses': {},
  'appearance.themeVars': {},
  'appearance.panelIconMappings': {},
  'appearance.fileIconMappings': {},
  'appearance.customIcons': [],
};

/**
 * Reset every key the previous stack set (`base`) back to its schema /
 * extra default. Merging the new resolved stack + user overrides on
 * top then reconstructs the look, and a layer that was removed,
 * disabled or reordered away cannot leak its values into the new
 * stack. Keys the stack never set are untouched, so an incomplete
 * base (lazy built-in not loaded yet) resets nothing it did not set.
 */
function resetBaseKeys(
  target: Record<string, unknown>,
  base: Record<string, unknown>,
  keep?: Record<string, unknown>,
): void {
  for (const key of Object.keys(base)) {
    if (!MANAGED.has(key)) continue;
    // In a patch, keys the new stack still sets are overwritten by the
    // merge below anyway; only dropped keys need an explicit reset.
    if (keep && key in keep) continue;
    const fallback =
      key in PROFILE_EXTRA_DEFAULTS ? PROFILE_EXTRA_DEFAULTS[key] : SCHEMA_DEFAULTS[key];
    target[key] = Array.isArray(fallback)
      ? [...fallback]
      : isRecord(fallback)
        ? { ...fallback }
        : fallback;
  }
}

/**
 * Capture live values as a profile settings snapshot (diff form:
 * theme-managed keys differing from the stack base, other schema keys
 * differing from schema defaults, plus non-schema extras). Diffing
 * managed keys against the base matters: a tweak equal to the schema
 * default still differs from the profile and must be stored.
 */
export function snapshotProfileSettings(
  values: Record<string, unknown>,
  base: Record<string, unknown> = {},
): ProfileSettingsSnapshot {
  const snapshot: ProfileSettingsSnapshot = {};
  for (const [key, value] of Object.entries(values)) {
    if (PROFILE_META_KEYS.has(key) || value === undefined) continue;
    const baseline = MANAGED.has(key) && key in base ? base[key] : SCHEMA_DEFAULTS[key];
    if (key in SCHEMA_DEFAULTS && sameValue(value, baseline)) continue;
    snapshot[key] = value;
  }
  return snapshot;
}

/**
 * Migration from global settings: a record whose profile state has no
 * per-profile snapshots seeds the active bucket from the current
 * (global) values. Records already migrated, or with no profile state
 * at all, pass through untouched (the first switch captures instead).
 */
export function migrateLegacyProfileSettings(
  values: Record<string, unknown>,
): Record<string, unknown> {
  if (!isRecord(values['appearance.profileState'])) return values;
  const state = parseProfileState(values['appearance.profileState']);
  if (Object.keys(state.settingsByProfile).length > 0) return values;
  return {
    ...values,
    'appearance.profileState': {
      ...state,
      settingsByProfile: {
        [settingsBucketId(state.activeProfileId)]: snapshotProfileSettings(values, state.base),
      },
    },
  };
}

/**
 * Effective values for applySettings: defaults are already in `values`;
 * stack layers override them, user overrides (diff vs base) win last.
 * Returns `values` untouched when no stack is active.
 */
export function resolveThemedValues(
  values: Record<string, unknown>,
  state: ProfileState,
): Record<string, unknown> {
  if (state.stack.length === 0) return values;
  const resolved = resolveStack(state);
  const effective: Record<string, unknown> = { ...values };
  resetBaseKeys(effective, state.base);
  mergeLayerSettings(effective, resolved);
  mergeLayerSettings(effective, userOverrides(values, state.base));
  return effective;
}

/**
 * Patch that activates a profile atomically: stack = the expanded
 * inheritance stack (parents first), base = resolved stack, settings =
 * the target profile's own snapshot (see stackPatch). Caller passes
 * the patch to updateSettingsValues; pre-loading lazy built-ins for
 * the whole chain first makes the resolved base complete.
 */
export function profileActivationPatch(
  values: Record<string, unknown>,
  state: ProfileState,
  profileId: string,
): Record<string, unknown> | null {
  if (!findProfile(state, profileId)) return null;
  return stackPatch(values, state, expandedProfileStack(state, profileId), profileId);
}

/**
 * Patch that replaces the stack (reorder/enable/add/remove in the editor,
 * profile activation, clear stack).
 *
 * Same active profile: stack edit within the profile — live tweaks stay
 * on top of the new stack. Changed active profile: a settings switch —
 * capture the outgoing bucket's live values, reset to defaults, inherit
 * non-managed values on first visit, apply the stack, then restore the
 * incoming bucket's snapshot. See docs/plans/settings-per-profile.md.
 */
export function stackPatch(
  values: Record<string, unknown>,
  state: ProfileState,
  stack: StackLayerRef[],
  activeProfileId: string | null = state.activeProfileId,
): Record<string, unknown> {
  const nextState: ProfileState = { ...state, stack, activeProfileId };
  const resolved = resolveStack(nextState);
  const patch: Record<string, unknown> = {};
  if (activeProfileId === state.activeProfileId) {
    // Same-profile stack edit: keys the old stack set but the new one
    // does not must revert, not keep the removed layer's values.
    resetBaseKeys(patch, state.base, resolved);
    mergeLayerSettings(patch, resolved);
    mergeLayerSettings(patch, userOverrides(values, state.base));
    patch['appearance.profileState'] = { ...nextState, base: resolved };
    return patch;
  }
  const settingsByProfile = {
    ...state.settingsByProfile,
    [settingsBucketId(state.activeProfileId)]: snapshotProfileSettings(values, state.base),
  };
  const target = settingsByProfile[settingsBucketId(activeProfileId)];
  // Reset every key the outgoing profile could have set: schema keys to
  // schema defaults, extras to empty defaults, unknown extras to
  // undefined (dropped on persist) unless the snapshot restores them.
  for (const [key, value] of Object.entries(SCHEMA_DEFAULTS)) {
    patch[key] = PROFILE_META_KEYS.has(key) && key in values ? values[key] : value;
  }
  for (const [key, value] of Object.entries(PROFILE_EXTRA_DEFAULTS)) {
    patch[key] = Array.isArray(value) ? [...value] : value;
  }
  for (const key of Object.keys(values)) {
    if (!PROFILE_META_KEYS.has(key) && !(key in patch)) patch[key] = undefined;
  }
  if (!target) {
    // First visit: account preferences (non-theme-managed keys) carry
    // in once; theme-managed keys come from the profile alone.
    for (const [key, value] of Object.entries(values)) {
      if (!PROFILE_META_KEYS.has(key) && !MANAGED.has(key) && value !== undefined) {
        patch[key] = value;
      }
    }
  }
  mergeLayerSettings(patch, resolved);
  if (target) {
    for (const [key, value] of Object.entries(target)) patch[key] = value;
  }
  patch['appearance.profileState'] = { ...nextState, base: resolved, settingsByProfile };
  return patch;
}

/** Folder files for export: filename -> YAML text (profile folder shape). */
export function profileFolderFiles(profile: ProfileFolder): Record<string, string> {
  const files: Record<string, string> = {
    'profile.yaml': stringifyYaml(profile.manifest),
  };
  for (const kind of THEME_LAYER_KINDS) {
    const doc = profile.layers[kind];
    if (doc) files[`${kind}.yaml`] = stringifyYaml(doc);
  }
  return files;
}

/** Parse imported folder files (name -> text) into a profile folder. */
export function profileFromFiles(files: Record<string, string>): ProfileFolder | null {
  const byBase = new Map<string, string>();
  for (const [name, text] of Object.entries(files)) {
    byBase.set(name.split('/').pop()?.toLowerCase() ?? name, text);
  }
  const parse = (stem: string): unknown => {
    const text = byBase.get(`${stem}.yaml`) ?? byBase.get(`${stem}.json`);
    if (!text) return null;
    try {
      return parseYaml(text);
    } catch {
      return null;
    }
  };
  // Foreign theme files import as colour-only profiles, recognised by
  // content (docs/plans/styling-theme-import.md): VS Code colour theme
  // JSON, Windows Terminal scheme JSON, Windows `.theme` INI, iTerm2
  // `.itermcolors` plist.
  const manifest = parse('profile');
  if (!manifest) {
    for (const [name, text] of Object.entries(files)) {
      try {
        const doc: unknown = JSON.parse(text);
        if (isRecord(doc) && isRecord(doc.colors)) {
          const vscode = vscodeThemeProfile(doc);
          // A colours document with no mapped vars must not block a
          // recognisable theme in another file of the same import.
          if (vscode) return vscode;
        }
        // Windows Terminal: a bare scheme, a schemes array, or a
        // settings document carrying `schemes: [...]` (first valid).
        const candidates: unknown[] = Array.isArray(doc)
          ? doc
          : isRecord(doc) && Array.isArray(doc.schemes)
            ? doc.schemes
            : [doc];
        for (const candidate of candidates) {
          const scheme = parseWindowsTerminalScheme(candidate);
          if (scheme) return importedThemeProfile(scheme);
        }
      } catch {
        // not JSON; keep looking
      }
      const windows = parseWindowsTheme(text);
      if (windows) return importedThemeProfile(windows);
      const stem = name
        .split('/')
        .pop()
        ?.replace(/\.[^.]+$/, '');
      const iterm = parseItermColors(text, stem);
      if (iterm) return importedThemeProfile(iterm);
    }
    return null;
  }
  return parseProfileFolder({
    manifest,
    layers: Object.fromEntries(THEME_LAYER_KINDS.map((kind) => [kind, parse(kind)])),
  });
}

/** Wrap a normalised foreign theme into a colour-only profile. */
export function importedThemeProfile(theme: ImportedTheme): ProfileFolder {
  const id =
    theme.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'imported-theme';
  return {
    manifest: { id, label: theme.name, description: theme.description, stack: ['color'] },
    layers: {
      color: {
        kind: 'color',
        label: `${theme.name} colour`,
        settings: {
          'appearance.theme': theme.light ? 'light' : 'dark',
          'appearance.themeVars': theme.light
            ? { dark: {}, light: theme.vars }
            : { dark: theme.vars, light: {} },
        },
      },
    },
  };
}

const VSCODE_COLOR_MAP: Record<string, string> = {
  'editor.background': '--editor-background',
  'editor.foreground': '--editor-foreground',
  'editor.lineHighlightBackground': '--editor-line-highlight',
  'editor.selectionBackground': '--editor-selection',
  'editorCursor.foreground': '--editor-cursor',
  'editorLineNumber.foreground': '--editor-line-number',
  'editorLineNumber.activeForeground': '--editor-line-number-active',
  'editorIndentGuide.background1': '--editor-indent-guide',
  'editorWidget.background': '--editor-widget-background',
  'editorWidget.border': '--editor-widget-border',
  'sideBar.background': '--sidebar',
  'sideBar.foreground': '--sidebar-foreground',
  'list.activeSelectionBackground': '--sidebar-accent',
  'list.activeSelectionForeground': '--sidebar-accent-foreground',
  'activityBar.background': '--shell-background',
  'statusBar.background': '--statusbar-background',
  'statusBar.foreground': '--statusbar-foreground',
  'titleBar.activeBackground': '--titlebar-background',
  'titleBar.activeForeground': '--titlebar-foreground',
  'tab.activeBackground': '--tab-active-background',
  'tab.activeForeground': '--tab-active-foreground',
  'tab.inactiveBackground': '--tab-background',
  'tab.inactiveForeground': '--tab-foreground',
  'tab.border': '--tab-border',
  'panel.background': '--background',
  'terminal.background': '--terminal-background',
  'terminal.foreground': '--terminal-foreground',
  'button.background': '--primary',
  'button.foreground': '--primary-foreground',
  'input.background': '--card',
  'input.border': '--input',
  focusBorder: '--ring',
  'badge.background': '--sidebar-primary',
  'badge.foreground': '--sidebar-primary-foreground',
  'scrollbarSlider.background': '--scrollbar-thumb',
};

/** Convert a VS Code theme JSON document into a colour-only profile. */
export function vscodeThemeProfile(doc: Record<string, unknown>): ProfileFolder | null {
  if (!isRecord(doc.colors)) return null;
  const name = typeof doc.name === 'string' && doc.name ? doc.name : 'Imported VS Code theme';
  const id = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(doc.colors)) {
    const mapped = VSCODE_COLOR_MAP[key];
    // Only hex colours land in CSS vars; anything else in an imported
    // file (url(...), expressions, junk) is dropped, not injected.
    if (
      mapped &&
      typeof value === 'string' &&
      /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value.trim())
    ) {
      vars[mapped] = value.trim().toLowerCase();
    }
  }
  // `type` wins when present; themes without one classify by surface.
  const light =
    doc.type === 'light' || doc.type === 'hc-light'
      ? true
      : doc.type === 'dark' || doc.type === 'hc-dark'
        ? false
        : isLightHex(vars['--editor-background'] ?? vars['--background'] ?? '');
  if (Object.keys(vars).length === 0) return null;
  if (vars['--editor-background']) vars['--background'] ??= vars['--editor-background'];
  if (vars['--editor-foreground']) vars['--foreground'] ??= vars['--editor-foreground'];
  return {
    manifest: {
      id: id || 'vscode-import',
      label: name,
      description: 'Imported VS Code colour theme.',
      stack: ['color'],
    },
    layers: {
      color: {
        kind: 'color',
        label: `${name} colour`,
        settings: {
          'appearance.theme': light ? 'light' : 'dark',
          'appearance.themeVars': light ? { dark: {}, light: vars } : { dark: vars, light: {} },
        },
      },
    },
  };
}
import { parseZedTheme } from '@/lib/theme-import/parse-zed-theme';
import zedManifest from '../../profiles/zed/profile.json';
  { manifest: zedManifest as ProfileManifest, layers: {}, builtin: true },
  zed: async () => ({
    layout: (await import('../../profiles/zed/layout.json')).default as ThemeLayerDoc,
    color: (await import('../../profiles/zed/color.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../profiles/zed/ui-icons.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../profiles/zed/file-icons.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../profiles/zed/context-menu.json')).default as ThemeLayerDoc,
    keybindings: (await import('../../profiles/zed/keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../profiles/zed/video.json')).default as ThemeLayerDoc,
    promise = loader().then((layers) => {
      const profile = BUILTIN_PROFILES.find((p) => p.manifest.id === id);
      if (profile) profile.layers = layers;
      return true;
    });
    ? raw.manifest.stack.filter((k): k is ThemeLayerKind =>
        THEME_LAYER_KINDS.includes(k as ThemeLayerKind),
      )
  const userProfiles = Array.isArray(raw.userProfiles)
  const stack = Array.isArray(raw.stack)
          merged[mode] = {
            ...value[mode],
          };
  for (const [key, value] of Object.entries(SCHEMA_DEFAULTS)) patch[key] = value;
  // `.itermcolors` plist, Zed theme family JSON.
        const doc = JSON.parse(text) as Record<string, unknown>;
        if (isRecord(doc.colors)) return vscodeThemeProfile(doc);
        const zed = parseZedTheme(doc);
        if (zed) return importedThemeProfile(zed);
        const scheme = parseWindowsTerminalScheme(doc);
        if (scheme) return importedThemeProfile(scheme);
  const light = doc.type === 'light' || doc.type === 'hc-light';
    if (mapped && typeof value === 'string') vars[mapped] = value;
 * A built-in profile is a RESOURCE PACK: a folder of JSON documents
 * under .data/resourcepacks/<pack>/, files named per pack, each
 * subfolder holding as many options as the pack ships
 * (<pack>.json is the default option, <pack>-<option>.json adds one):
 *   profiles/<pack>.json            manifest {id,label,description,stack}
 *   profiles/<pack>-context-menu.json {kind:'context-menu',…}
 *   profiles/<pack>-keybindings.json  {kind:'keybindings',…}
 *   profiles/<pack>-video.json        {kind:'video',…}
 *   layouts/<pack>.json   {kind:'layout',  label, settings:{…}}
 *   themes/<pack>.json    {kind:'color',   label, settings:{…}}
 *   icons/ui/<pack>.json   {kind:'ui-icons',label, settings:{…}}
 *   icons/file/<pack>.json {kind:'file-icons',label,settings:{…}}
 *   languages/            language options the pack ships
 * Postgres per account) and mirrored to .data/user-profiles/<userId>/<id>/ on
import chatgptManifest from '../../.data/resourcepacks/chatgpt/profiles/chatgpt.json';
import claudeManifest from '../../.data/resourcepacks/claude/profiles/claude.json';
import dockflowColor from '../../.data/resourcepacks/dockflow/themes/dockflow.json';
import dockflowContextMenu from '../../.data/resourcepacks/dockflow/profiles/dockflow-context-menu.json';
import dockflowFileIcons from '../../.data/resourcepacks/dockflow/icons/file/dockflow.json';
import dockflowKeybindings from '../../.data/resourcepacks/dockflow/profiles/dockflow-keybindings.json';
import dockflowLayout from '../../.data/resourcepacks/dockflow/layouts/dockflow.json';
import dockflowManifest from '../../.data/resourcepacks/dockflow/profiles/dockflow.json';
import dockflowUiIcons from '../../.data/resourcepacks/dockflow/icons/ui/dockflow.json';
import dockflowVideo from '../../.data/resourcepacks/dockflow/profiles/dockflow-video.json';
import macosManifest from '../../.data/resourcepacks/macos/profiles/macos.json';
import vscodeManifest from '../../.data/resourcepacks/vscode/profiles/vscode.json';
import windowsManifest from '../../.data/resourcepacks/windows/profiles/windows.json';
import windowsXpManifest from '../../.data/resourcepacks/windows-xp/profiles/windows-xp.json';
    layout: (await import('../../.data/resourcepacks/vscode/layouts/vscode.json')).default as ThemeLayerDoc,
    color: (await import('../../.data/resourcepacks/vscode/themes/vscode.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../.data/resourcepacks/vscode/icons/ui/vscode.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../.data/resourcepacks/vscode/icons/file/vscode.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../.data/resourcepacks/vscode/profiles/vscode-context-menu.json'))
      .default as ThemeLayerDoc,
    keybindings: (await import('../../.data/resourcepacks/vscode/profiles/vscode-keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../.data/resourcepacks/vscode/profiles/vscode-video.json')).default as ThemeLayerDoc,
    layout: (await import('../../.data/resourcepacks/claude/layouts/claude.json')).default as ThemeLayerDoc,
    color: (await import('../../.data/resourcepacks/claude/themes/claude.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../.data/resourcepacks/claude/icons/ui/claude.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../.data/resourcepacks/claude/icons/file/claude.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../.data/resourcepacks/claude/profiles/claude-context-menu.json'))
      .default as ThemeLayerDoc,
    keybindings: (await import('../../.data/resourcepacks/claude/profiles/claude-keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../.data/resourcepacks/claude/profiles/claude-video.json')).default as ThemeLayerDoc,
    layout: (await import('../../.data/resourcepacks/chatgpt/layouts/chatgpt.json')).default as ThemeLayerDoc,
    color: (await import('../../.data/resourcepacks/chatgpt/themes/chatgpt.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../.data/resourcepacks/chatgpt/icons/ui/chatgpt.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../.data/resourcepacks/chatgpt/icons/file/chatgpt.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../.data/resourcepacks/chatgpt/profiles/chatgpt-context-menu.json'))
      .default as ThemeLayerDoc,
    keybindings: (await import('../../.data/resourcepacks/chatgpt/profiles/chatgpt-keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../.data/resourcepacks/chatgpt/profiles/chatgpt-video.json')).default as ThemeLayerDoc,
    layout: (await import('../../.data/resourcepacks/macos/layouts/macos.json')).default as ThemeLayerDoc,
    color: (await import('../../.data/resourcepacks/macos/themes/macos.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../.data/resourcepacks/macos/icons/ui/macos.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../.data/resourcepacks/macos/icons/file/macos.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../.data/resourcepacks/macos/profiles/macos-context-menu.json'))
      .default as ThemeLayerDoc,
    keybindings: (await import('../../.data/resourcepacks/macos/profiles/macos-keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../.data/resourcepacks/macos/profiles/macos-video.json')).default as ThemeLayerDoc,
    layout: (await import('../../.data/resourcepacks/windows/layouts/windows.json')).default as ThemeLayerDoc,
    color: (await import('../../.data/resourcepacks/windows/themes/windows.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../.data/resourcepacks/windows/icons/ui/windows.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../.data/resourcepacks/windows/icons/file/windows.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../.data/resourcepacks/windows/profiles/windows-context-menu.json'))
      .default as ThemeLayerDoc,
    keybindings: (await import('../../.data/resourcepacks/windows/profiles/windows-keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../.data/resourcepacks/windows/profiles/windows-video.json')).default as ThemeLayerDoc,
    layout: (await import('../../.data/resourcepacks/windows-xp/layouts/windows-xp.json')).default as ThemeLayerDoc,
    color: (await import('../../.data/resourcepacks/windows-xp/themes/windows-xp.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../.data/resourcepacks/windows-xp/icons/ui/windows-xp.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../.data/resourcepacks/windows-xp/icons/file/windows-xp.json'))
      .default as ThemeLayerDoc,
    'context-menu': (await import('../../.data/resourcepacks/windows-xp/profiles/windows-xp-context-menu.json'))
      .default as ThemeLayerDoc,
    keybindings: (await import('../../.data/resourcepacks/windows-xp/profiles/windows-xp-keybindings.json'))
      .default as ThemeLayerDoc,
    video: (await import('../../.data/resourcepacks/windows-xp/profiles/windows-xp-video.json')).default as ThemeLayerDoc,
/** Video preference keys (settings.json "video" section) are theme-managed
  // context menu customization (context-menu.json layer)
/** Folder files for export: filename -> JSON text (profile folder shape). */
    'profile.json': `${JSON.stringify(profile.manifest, null, 2)}\n`,
    if (doc) files[`${kind}.json`] = `${JSON.stringify(doc, null, 2)}\n`;
  const parse = (name: string): unknown => {
    const text = byBase.get(name);
      return JSON.parse(text);
  const manifest = parse('profile.json');
    layers: Object.fromEntries(THEME_LAYER_KINDS.map((kind) => [kind, parse(`${kind}.json`)])),
  'general.windowFocusMode',
  'general.windowAutoRaiseDelayMs',
 *   profiles/<id>/profile.json    manifest {id,label,description,stack}
 *   profiles/<id>/layout.json     {kind:'layout',  label, settings:{…}}
 *   profiles/<id>/color.json      {kind:'color',   label, settings:{…}}
 *   profiles/<id>/ui-icons.json   {kind:'ui-icons',label, settings:{…}}
 *   profiles/<id>/file-icons.json {kind:'file-icons',label,settings:{…}}
 *   profiles/<id>/context-menu.json {kind:'context-menu',label,settings:{'general.contextMenu':{…}}}
 *   profiles/<id>/keybindings.json  {kind:'keybindings',label,settings:{'keybindings.overrides':{…}}}
 *   profiles/<id>/video.json      {kind:'video', label, settings:{'video.*':…}}
import { VSCODE_COLOR_MAP } from '@/lib/vscode-color-map';
import chatgptManifest from '../../profiles/chatgpt/profile.json';
import claudeManifest from '../../profiles/claude/profile.json';
import dockflowColor from '../../profiles/dockflow/color.json';
import dockflowContextMenu from '../../profiles/dockflow/context-menu.json';
import dockflowFileIcons from '../../profiles/dockflow/file-icons.json';
import dockflowKeybindings from '../../profiles/dockflow/keybindings.json';
import dockflowLayout from '../../profiles/dockflow/layout.json';
import dockflowManifest from '../../profiles/dockflow/profile.json';
import dockflowUiIcons from '../../profiles/dockflow/ui-icons.json';
import dockflowVideo from '../../profiles/dockflow/video.json';
import macosManifest from '../../profiles/macos/profile.json';
import vscodeManifest from '../../profiles/vscode/profile.json';
import windowsManifest from '../../profiles/windows/profile.json';
    layout: (await import('../../profiles/vscode/layout.json')).default as ThemeLayerDoc,
    color: (await import('../../profiles/vscode/color.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../profiles/vscode/ui-icons.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../profiles/vscode/file-icons.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../profiles/vscode/context-menu.json'))
    keybindings: (await import('../../profiles/vscode/keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../profiles/vscode/video.json')).default as ThemeLayerDoc,
    layout: (await import('../../profiles/claude/layout.json')).default as ThemeLayerDoc,
    color: (await import('../../profiles/claude/color.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../profiles/claude/ui-icons.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../profiles/claude/file-icons.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../profiles/claude/context-menu.json'))
    keybindings: (await import('../../profiles/claude/keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../profiles/claude/video.json')).default as ThemeLayerDoc,
    layout: (await import('../../profiles/chatgpt/layout.json')).default as ThemeLayerDoc,
    color: (await import('../../profiles/chatgpt/color.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../profiles/chatgpt/ui-icons.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../profiles/chatgpt/file-icons.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../profiles/chatgpt/context-menu.json'))
    keybindings: (await import('../../profiles/chatgpt/keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../profiles/chatgpt/video.json')).default as ThemeLayerDoc,
    layout: (await import('../../profiles/macos/layout.json')).default as ThemeLayerDoc,
    color: (await import('../../profiles/macos/color.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../profiles/macos/ui-icons.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../profiles/macos/file-icons.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../profiles/macos/context-menu.json'))
    keybindings: (await import('../../profiles/macos/keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../profiles/macos/video.json')).default as ThemeLayerDoc,
    layout: (await import('../../profiles/windows/layout.json')).default as ThemeLayerDoc,
    color: (await import('../../profiles/windows/color.json')).default as ThemeLayerDoc,
    'ui-icons': (await import('../../profiles/windows/ui-icons.json')).default as ThemeLayerDoc,
    'file-icons': (await import('../../profiles/windows/file-icons.json')).default as ThemeLayerDoc,
    'context-menu': (await import('../../profiles/windows/context-menu.json'))
    keybindings: (await import('../../profiles/windows/keybindings.json')).default as ThemeLayerDoc,
    video: (await import('../../profiles/windows/video.json')).default as ThemeLayerDoc,
  'editor.wordWrap',
  'editor.wordWrapColumn',
  'editor.wrappingIndent',
  'editor.lineNumbers',
  'editor.glyphMargin',
  'editor.overviewRuler',
  'editor.renderLineHighlight',
  'editor.cursorWidth',
  'editor.minimapSide',
  'editor.minimapScale',
  'editor.minimapShowSlider',
  'editor.unicodeHighlightInvisible',
  'editor.guidesBracketPairsHorizontal',
  'editor.scrollBeyondLastColumn',
  'editor.dragAndDrop',
  'workbench.editor.showTabs',
  'explorer.fileNesting.expand',
  'workbench.panel.alignment',
  'workbench.editor.editorActionsLocation',
  'terminal.integrated.tabs.enabled',
  'workbench.welcomePage.walkthroughs.openOnInstall',
  'telemetry.telemetryLevel',
  'update.channel',
  'extensions.autoUpdate',
  'extensions.ignoreRecommendations',
  // VS Code colour theme JSON (single file, `colors` map) imports as a
  // colour-only profile.
    for (const text of byBase.values()) {
