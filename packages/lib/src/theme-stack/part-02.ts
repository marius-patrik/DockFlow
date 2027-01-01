/** Part 2 of 3 — split from ../theme-stack.ts; entry re-exports all parts. */
import { mergeContextMenuConfigs, parseContextMenuConfig } from '../context-menu-config';
import { profileSettingsFromLayoutDocument } from '../declarative-layout/profile-settings-from-layout-document';
import { stackProfileLayoutLayers } from '../declarative-layout/stack-profile-layout-layers';
import { migrateSettingKeys } from '../migrate-setting-keys';
import { migrateThemeVars } from '../migrate-theme-vars';
import { SETTING_DEFAULTS, type SettingKey } from '../settings-defaults';
import type {
  ProfileFolder,
  ProfileSettingsSnapshot,
  ProfileState,
  StackLayerRef,
  ThemeLayerDoc,
  ThemeLayerKind,
} from './part-01';
import {
  BUILTIN_PROFILES,
  EMPTY_PROFILE_STATE,
  NO_PROFILE_BUCKET,
  THEME_LAYER_KINDS,
  VIDEO_MANAGED_KEYS,
} from './part-01';

export const THEME_MANAGED_KEYS: readonly SettingKey[] = [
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
  'appearance.sidebarCollapseMode',
  'appearance.sidebarPosition',
  'appearance.sidebarWidth',
  'appearance.tabDisplay',
  'appearance.tabBarVisibility',
  'appearance.tabCloseVisibility',
  'appearance.toastPosition',
  'appearance.toastDuration',
  'appearance.tabStyle',
  'appearance.highlightStyle',
  'appearance.dropTargetStyle',
  'appearance.menuMotion',
  'appearance.dialogMotion',
  'appearance.panelMotion',
  'appearance.toastMotion',
  'general.pinnedDockAttention',
  'appearance.windowMinimizeEffect',
  'general.pinnedDockMinimizeIntoIcon',
  'appearance.tabPlusAlignment',
  'appearance.sidebarVisible',
  'appearance.titlebarVisible',
  'appearance.toolbarVisible',
  'appearance.titlebarPlacement',
  'appearance.statusbarVisible',
  'appearance.statusbarPlacement',
  'appearance.mainCorners',
  'appearance.floatingCorners',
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
  'general.commandPalettePlacement',
  'general.secondaryPanelEnabled',
  'general.secondaryPanelLocation',
  'general.tilingLayout',
  'general.windowGap',
  'general.mainStackRatio',
  'general.windowSnapEnabled',
  'general.windowFocusMode',
  'general.windowAutoRaiseDelayMs',
  'general.secondaryPanelToggleLocation',
  'general.secondarySidebarEnabled',
  'general.secondarySidebarSide',
  'general.secondarySidebarWidth',
  'general.secondarySidebarToggleLocation',
  'general.settingsButtonLocation',
  'general.languageMenuLocation',
  'general.shellLayout',
  // The declarative layout tree is profile structure (PLAN 27):
  // captured/restored per profile like the v8 regions it succeeds.
  'general.declarativeLayout',
  'general.toolbarLabels',
  'general.appVersionFormat',
  'general.panelToolbar',
  'general.appSearchInputs',
  'general.omnibarLocationSelector',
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
  'agent.composerLayout',
  'agent.messageAlignment',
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
  'editor.backgroundColor',
  'editor.foregroundColor',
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
  'editor.hover.enabled',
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
  // workbench/window/files/explorer/search/git/terminal (VS Code slice 9
  // settings data; the full list is WORKSPACE_SETTING_KEYS in
  // lib/workbench-options)
  'workbench.treeIndent',
  'workbench.treeRenderIndentGuides',
  'workbench.fontAliasing',
  'workbench.editorLabelFormat',
  'window.title',
  'window.menuBarVisibility',
  'window.commandCenter',
  'workbench.treeExpandMode',
  'workbench.listHorizontalScrolling',
  'workbench.activityBarCompact',
  'workbench.listKeyboardNavigation',
  'workbench.secondarySideBarDefaultVisibility',
  'workbench.viewAlwaysShowHeaderActions',
  'chat.commandCenterEnabled',
  'window.customTitleBarVisibility',
  'window.titleBarStyle',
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
  'git.blame.editorDecoration.enabled',
  'git.blameEditorDecorationEnabled',
  'terminal.fontFamily',
  'terminal.backgroundColor',
  'terminal.foregroundColor',
  'terminal.copyOnSelection',
  'terminal.profiles',
  'terminal.defaultProfile',
  'terminal.shellIntegration',
  'terminal.tabTitle',
  'terminal.commandBlocks',
  'terminal.commandHistory',
  'terminal.bellAnnounce',
  'terminal.screenReaderMode',
  'terminal.fontSize',
  // color
  'appearance.theme',
  'appearance.themeScheduleLightAt',
  'appearance.themeScheduleDarkAt',
  'appearance.accentColor',
  'appearance.accentPreset',
  'appearance.fontSizeFloor',
  'appearance.themeVars',
  // icons
  'appearance.animateIcons',
  'appearance.motion',
  'appearance.material',
  'appearance.wallpaper',
  'appearance.wallpaperCustom',
  'appearance.wallpaperColor',
  'appearance.wallpaperOnEmptyArea',
  'appearance.wallpaperFit',
  'appearance.wallpaperPosition',
  'appearance.wallpaperOpacity',
  'appearance.wallpaperBlur',
  'appearance.wallpaperScrim',
  'appearance.reduceTransparency',
  'appearance.increaseContrast',
  'appearance.colourVisionSafe',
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
  // editor/workbench canonical VS Code keys (settings batches 3/4)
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
  'workbench.personalisedStart.enabled',
  'telemetry.telemetryLevel',
  'update.channel',
  'extensions.autoUpdate',
  'extensions.ignoreRecommendations',
  'git.openRepositoryInParentFolders',
  'debug.toolBarLocation',
  'debug.openDebug',
  'security.workspace.trust.enabled',
  'remote.autoForwardPorts',
  'inlineAgent.enabled',
  'files.simpleDialog.enable',
  // video preferences (video.json layer)
  ...VIDEO_MANAGED_KEYS,
];
export const MANAGED: ReadonlySet<string> = new Set(THEME_MANAGED_KEYS);

/** Schema defaults: the diff baseline before any stack was ever applied. */
export const SCHEMA_DEFAULTS: Record<string, unknown> = SETTING_DEFAULTS;

export function isRecord(value: unknown): value is Record<string, unknown> {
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

export function parseCommandStringMap(
  raw: unknown,
  maxValueLength: number,
): Record<string, string> {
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

export function parseLayerDoc(raw: unknown, kind: ThemeLayerKind): ThemeLayerDoc | null {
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
  const doc: ThemeLayerDoc = {
    kind,
    label: typeof raw.label === 'string' && raw.label ? raw.label : kind,
    settings,
  };
  if (kind === 'layout') {
    if (raw.root !== undefined) doc.root = raw.root;
    if (isRecord(raw.patch)) doc.patch = raw.patch;
    if (raw.detached !== undefined) doc.detached = raw.detached;
  }
  return doc;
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
    codeProfile: isRecord(raw.codeProfile) ? raw.codeProfile : undefined,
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

/**
 * Whether every enabled stack layer's document is loaded, so resolving
 * the stack right now applies the whole profile. A lazy built-in whose
 * YAML chunks have not arrived yet (or a ref whose profile/layer does
 * not exist) reports false: the shell is still rendering whatever the
 * stored live values carry, not this stack. Disabled refs never block,
 * and an empty stack is trivially applied. `applySettings` stamps this
 * on `<html data-profile-applied>` so capture tooling can wait for the
 * real profile instead of screenshotting the pre-load render.
 */
export function profileStackApplied(state: ProfileState): boolean {
  return state.stack.every(
    (ref) => !ref.enabled || findProfile(state, ref.profileId)?.layers[ref.kind] !== undefined,
  );
}

/** Merge one layer's settings into an accumulator (per-key, themeVars deep). */
export function mergeLayerSettings(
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
  const layoutLayers: ThemeLayerDoc[] = [];
  for (const ref of state.stack) {
    if (!ref.enabled) continue;
    const doc = findProfile(state, ref.profileId)?.layers[ref.kind];
    if (doc) {
      mergeLayerSettings(resolved, doc.settings);
      if (ref.kind === 'layout') layoutLayers.push(doc);
    }
  }
  // Declarative layout trees (PLAN 27): when any layout layer carries
  // an explicit root/patch, the stacked tree is the structure and
  // resolves into `general.declarativeLayout` alongside the merged
  // settings. A malformed tree fails closed to the plain settings
  // merge — the shell never composes blank.
  if (
    layoutLayers.some(
      (doc) => doc.root !== undefined || doc.patch !== undefined || doc.detached !== undefined,
    )
  ) {
    try {
      const { document } = stackProfileLayoutLayers(layoutLayers);
      mergeLayerSettings(resolved, profileSettingsFromLayoutDocument(document));
    } catch {
      // Plain settings merge above already applied.
    }
  }
  return resolved;
}

export const sameValue = (a: unknown, b: unknown): boolean =>
  Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);

/**
 * Whether the stored base covers every key the stack resolves. Every
 * activation writes a complete base; an incomplete one is a legacy or
 * pre-lazy-load record whose live values cannot be told apart from a
 * previous profile's leftovers.
 */
export function baseCoversResolved(
  base: Record<string, unknown>,
  resolved: Record<string, unknown>,
): boolean {
  return Object.keys(resolved).every((key) => key in base);
}

/**
 * User layer: managed keys in `values` that differ from the stack base.
 *
 * `resolved` is the active stack's own resolved settings. When the
 * base does not cover the resolved stack, managed keys outside the
 * base are unproven: the base is the only record of what the stack
 * last applied, so without it a live value cannot be told apart from
 * a previous profile's leftover (legacy records, a base written
 * before lazy layers loaded). The stack wins for those keys — the
 * active profile always renders as itself. A complete base proves
 * every tweak, including on keys the stack never sets.
 */
export function userOverrides(
  values: Record<string, unknown>,
  base: Record<string, unknown>,
  resolved?: Record<string, unknown>,
): Record<string, unknown> {
  const unproven = resolved !== undefined && !baseCoversResolved(base, resolved);
  const overrides: Record<string, unknown> = {};
  for (const key of THEME_MANAGED_KEYS) {
    if (!(key in values)) continue;
    if (unproven && !(key in base)) continue;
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
export const PROFILE_META_KEYS = new Set([
  'appearance.profileState',
  'general.pinnedPanelsDocumentMigrated',
  // Preferred themes describe which profile to be in when Theme is
  // System, so they live outside every bucket: capturing them per
  // profile would lose them on the switch they trigger
  // (.agents/requirements/vscode-panel-preferred-themes.md).
  'workbench.preferredDarkColorTheme',
  'workbench.preferredLightColorTheme',
]);
