/**
 * Stacking themes + profiles.
 *
 * A profile is a FOLDER of JSON documents:
 *   profiles/<id>/profile.json    manifest {id,label,description,stack}
 *   profiles/<id>/layout.json     {kind:'layout',  label, settings:{…}}
 *   profiles/<id>/color.json      {kind:'color',   label, settings:{…}}
 *   profiles/<id>/ui-icons.json   {kind:'ui-icons',label, settings:{…}}
 *   profiles/<id>/file-icons.json {kind:'file-icons',label,settings:{…}}
 *   profiles/<id>/context-menu.json {kind:'context-menu',label,settings:{'general.contextMenu':{…}}}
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
import chatgptColor from '../../profiles/chatgpt/color.json';
import chatgptContextMenu from '../../profiles/chatgpt/context-menu.json';
import chatgptFileIcons from '../../profiles/chatgpt/file-icons.json';
import chatgptLayout from '../../profiles/chatgpt/layout.json';
import chatgptManifest from '../../profiles/chatgpt/profile.json';
import chatgptUiIcons from '../../profiles/chatgpt/ui-icons.json';
import claudeColor from '../../profiles/claude/color.json';
import claudeContextMenu from '../../profiles/claude/context-menu.json';
import claudeFileIcons from '../../profiles/claude/file-icons.json';
import claudeLayout from '../../profiles/claude/layout.json';
import claudeManifest from '../../profiles/claude/profile.json';
import claudeUiIcons from '../../profiles/claude/ui-icons.json';
import dockflowColor from '../../profiles/dockflow/color.json';
import dockflowContextMenu from '../../profiles/dockflow/context-menu.json';
import dockflowFileIcons from '../../profiles/dockflow/file-icons.json';
import dockflowLayout from '../../profiles/dockflow/layout.json';
import dockflowManifest from '../../profiles/dockflow/profile.json';
import dockflowUiIcons from '../../profiles/dockflow/ui-icons.json';
import macosColor from '../../profiles/macos/color.json';
import macosContextMenu from '../../profiles/macos/context-menu.json';
import macosFileIcons from '../../profiles/macos/file-icons.json';
import macosLayout from '../../profiles/macos/layout.json';
import macosManifest from '../../profiles/macos/profile.json';
import macosUiIcons from '../../profiles/macos/ui-icons.json';
import vscodeColor from '../../profiles/vscode/color.json';
import vscodeContextMenu from '../../profiles/vscode/context-menu.json';
import vscodeFileIcons from '../../profiles/vscode/file-icons.json';
import vscodeLayout from '../../profiles/vscode/layout.json';
import vscodeManifest from '../../profiles/vscode/profile.json';
import vscodeUiIcons from '../../profiles/vscode/ui-icons.json';
import windowsColor from '../../profiles/windows/color.json';
import windowsContextMenu from '../../profiles/windows/context-menu.json';
import windowsFileIcons from '../../profiles/windows/file-icons.json';
import windowsLayout from '../../profiles/windows/layout.json';
import windowsManifest from '../../profiles/windows/profile.json';
import windowsUiIcons from '../../profiles/windows/ui-icons.json';
import settingsSchema from '../../settings.json';

export type ThemeLayerKind = 'layout' | 'color' | 'ui-icons' | 'file-icons' | 'context-menu';
export const THEME_LAYER_KINDS: ThemeLayerKind[] = [
  'layout',
  'color',
  'ui-icons',
  'file-icons',
  'context-menu',
];

export interface ThemeLayerDoc {
  kind: ThemeLayerKind;
  label: string;
  settings: Record<string, unknown>;
}

export interface ProfileManifest {
  id: string;
  label: string;
  description?: string;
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
): ProfileFolder => ({
  manifest: manifest as ProfileManifest,
  layers: {
    layout: layout as ThemeLayerDoc,
    color: color as ThemeLayerDoc,
    'ui-icons': uiIcons as ThemeLayerDoc,
    'file-icons': fileIcons as ThemeLayerDoc,
    'context-menu': contextMenu as ThemeLayerDoc,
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
  ),
  folder(
    vscodeManifest,
    vscodeLayout,
    vscodeColor,
    vscodeUiIcons,
    vscodeFileIcons,
    vscodeContextMenu,
  ),
  folder(
    claudeManifest,
    claudeLayout,
    claudeColor,
    claudeUiIcons,
    claudeFileIcons,
    claudeContextMenu,
  ),
  folder(
    chatgptManifest,
    chatgptLayout,
    chatgptColor,
    chatgptUiIcons,
    chatgptFileIcons,
    chatgptContextMenu,
  ),
  folder(macosManifest, macosLayout, macosColor, macosUiIcons, macosFileIcons, macosContextMenu),
  folder(
    windowsManifest,
    windowsLayout,
    windowsColor,
    windowsUiIcons,
    windowsFileIcons,
    windowsContextMenu,
  ),
];

/**
 * Settings keys a theme layer may set (and the user layer is diffed on).
 * Anything else in a layer document is ignored, so an imported profile
 * cannot smuggle arbitrary settings (language, chat model, …).
 */
export const THEME_MANAGED_KEYS: readonly string[] = [
  // layout
  'appearance.density',
  'appearance.fontSize',
  'appearance.uiScale',
  'appearance.sidebarCollapsed',
  'appearance.sidebarPosition',
  'appearance.sidebarWidth',
  'appearance.tabDisplay',
  'appearance.tabCloseVisibility',
  'appearance.tabStyle',
  'appearance.highlightStyle',
  'appearance.dropTargetStyle',
  'appearance.tabPlusAlignment',
  'appearance.titlebarPlacement',
  'appearance.statusbarPlacement',
  'appearance.mainCorners',
  'appearance.floatingCorners',
  'appearance.windowControls',
  'appearance.tooltipsEnabled',
  'appearance.tooltipDelay',
  'general.omnibarLocation',
  'general.explorerOpenEditors',
  'general.explorerOutline',
  'general.explorerTimeline',
  'general.omnibarBackdropStyle',
  'general.omnibarBackdropBlur',
  'general.omnibarBackdropColor',
  'general.omnibarBackdropOpacity',
  'general.secondaryPanelEnabled',
  'general.secondaryPanelLocation',
  'general.secondaryPanelToggleLocation',
  'general.secondarySidebarEnabled',
  'general.secondarySidebarSide',
  'general.secondarySidebarWidth',
  'general.secondarySidebarToggleLocation',
  'general.settingsButtonLocation',
  'general.languageMenuLocation',
  'general.shellLayout',
  'general.toolbarLabels',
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
  'general.pinnedPanels',
  'general.pinnedPlacement',
  'general.activityBarSide',
  'general.activityBarAlign',
  'general.activityBarStartButton',
  'general.pinnedDockPosition',
  'general.pinnedDockAlign',
  'general.pinnedDockOffset',
  'general.pinnedDockSize',
  'general.pinnedDockMagnification',
  'general.pinnedDockMagnificationScale',
  'general.pinnedDockAutoHide',
  'general.pinnedDockShowLabels',
  'general.pinnedDockRunningIndicator',
  'general.pinnedDockShowSettings',
  'general.activityBarLabels',
  'editor.fontSize',
  'editor.tabSize',
  'editor.insertSpaces',
  'editor.minimap',
  'editor.previewTabs',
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
  'window.autoDetectColorScheme',
  'files.autoSave',
  'files.autoSaveDelay',
  'files.trimTrailingWhitespace',
  'files.insertFinalNewline',
  'files.eol',
  'explorer.sortOrder',
  'explorer.confirmDelete',
  'explorer.autoReveal',
  'explorer.openEditorsVisible',
  'explorer.decorationsBadges',
  'explorer.decorationsColors',
  'search.maxResults',
  'git.enableSmartCommit',
  'git.confirmSync',
  'terminal.fontFamily',
  'terminal.copyOnSelection',
  'terminal.fontSize',
  // color
  'appearance.theme',
  'appearance.accentColor',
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
  // context menu customization (context-menu.json layer)
  'general.contextMenu',
  // keymap: a profile layer may ship keybindings (command id -> binding;
  // '' unbinds). User rebinds diff against the stack base as one record.
  'keybindings.overrides',
];
const MANAGED = new Set(THEME_MANAGED_KEYS);

/** Schema defaults: the diff baseline before any stack was ever applied. */
const SCHEMA_DEFAULTS: Record<string, unknown> = Object.fromEntries(
  (
    settingsSchema as { sections: { fields: { key: string; default: unknown }[] }[] }
  ).sections.flatMap((section) => section.fields.map((field) => [field.key, field.default])),
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseLayerDoc(raw: unknown, kind: ThemeLayerKind): ThemeLayerDoc | null {
  if (!isRecord(raw) || !isRecord(raw.settings)) return null;
  const settings: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(migrateSettingKeys(raw.settings))) {
    if (MANAGED.has(key)) settings[key] = value;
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
  const stack = Array.isArray(raw.manifest.stack)
    ? raw.manifest.stack.filter((k): k is ThemeLayerKind =>
        THEME_LAYER_KINDS.includes(k as ThemeLayerKind),
      )
    : THEME_LAYER_KINDS.filter((kind) => layers[kind]);
  return {
    manifest: {
      id,
      label: typeof raw.manifest.label === 'string' && raw.manifest.label ? raw.manifest.label : id,
      description:
        typeof raw.manifest.description === 'string' ? raw.manifest.description : undefined,
      stack: stack.length > 0 ? stack : THEME_LAYER_KINDS.filter((kind) => layers[kind]),
    },
    layers,
  };
}

export function parseProfileState(raw: unknown): ProfileState {
  if (!isRecord(raw)) return EMPTY_PROFILE_STATE;
  const userProfiles = Array.isArray(raw.userProfiles)
    ? raw.userProfiles
        .map(parseProfileFolder)
        .filter((entry): entry is ProfileFolder => entry !== null)
    : [];
  const stack = Array.isArray(raw.stack)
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
          merged[mode] = {
            ...(isRecord(current[mode]) ? current[mode] : {}),
            ...value[mode],
          };
        }
      }
      if (typeof value.preset === 'string') merged.preset = value.preset;
      target[key] = merged;
    } else if (key === 'general.contextMenu' && isRecord(value)) {
      target[key] = mergeContextMenuConfigs(
        parseContextMenuConfig(target[key]),
        parseContextMenuConfig(value),
      );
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
]);

/**
 * Empty defaults for non-schema extras, applied on a profile switch
 * before the stack and the target snapshot, so a key the target
 * profile never set cannot leak in from the outgoing profile.
 */
const PROFILE_EXTRA_DEFAULTS: Record<string, unknown> = {
  'general.pinnedPanels': [...DEFAULT_PINNED_PANELS],
  'general.shellLayout': null,
  'general.contextMenu': EMPTY_CONTEXT_MENU_CONFIG,
  'keybindings.overrides': {},
  'appearance.themeVars': {},
  'appearance.panelIconMappings': {},
  'appearance.fileIconMappings': {},
  'appearance.customIcons': [],
};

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
  mergeLayerSettings(effective, resolved);
  mergeLayerSettings(effective, userOverrides(values, state.base));
  return effective;
}

/**
 * Patch that activates a profile atomically: stack = the profile's layers
 * in manifest order, base = resolved stack, settings = the target
 * profile's own snapshot (see stackPatch). Caller passes the patch to
 * updateSettingsValues.
 */
export function profileActivationPatch(
  values: Record<string, unknown>,
  state: ProfileState,
  profileId: string,
): Record<string, unknown> | null {
  const profile = findProfile(state, profileId);
  if (!profile) return null;
  const stack: StackLayerRef[] = profile.manifest.stack
    .filter((kind) => profile.layers[kind])
    .map((kind) => ({ profileId, kind, enabled: true }));
  return stackPatch(values, state, stack, profileId);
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
  for (const [key, value] of Object.entries(SCHEMA_DEFAULTS)) patch[key] = value;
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

/** Folder files for export: filename -> JSON text (profile folder shape). */
export function profileFolderFiles(profile: ProfileFolder): Record<string, string> {
  const files: Record<string, string> = {
    'profile.json': `${JSON.stringify(profile.manifest, null, 2)}\n`,
  };
  for (const kind of THEME_LAYER_KINDS) {
    const doc = profile.layers[kind];
    if (doc) files[`${kind}.json`] = `${JSON.stringify(doc, null, 2)}\n`;
  }
  return files;
}

/** Parse imported folder files (name -> text) into a profile folder. */
export function profileFromFiles(files: Record<string, string>): ProfileFolder | null {
  const byBase = new Map<string, string>();
  for (const [name, text] of Object.entries(files)) {
    byBase.set(name.split('/').pop()?.toLowerCase() ?? name, text);
  }
  const parse = (name: string): unknown => {
    const text = byBase.get(name);
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  };
  // VS Code colour theme JSON (single file, `colors` map) imports as a
  // colour-only profile.
  const manifest = parse('profile.json');
  if (!manifest) {
    for (const text of byBase.values()) {
      try {
        const doc = JSON.parse(text) as Record<string, unknown>;
        if (isRecord(doc.colors)) return vscodeThemeProfile(doc);
      } catch {
        // not JSON; keep looking
      }
    }
    return null;
  }
  return parseProfileFolder({
    manifest,
    layers: {
      layout: parse('layout.json'),
      color: parse('color.json'),
      'ui-icons': parse('ui-icons.json'),
      'file-icons': parse('file-icons.json'),
      'context-menu': parse('context-menu.json'),
    },
  });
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
  const light = doc.type === 'light' || doc.type === 'hc-light';
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(doc.colors)) {
    const mapped = VSCODE_COLOR_MAP[key];
    if (mapped && typeof value === 'string') vars[mapped] = value;
  }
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
