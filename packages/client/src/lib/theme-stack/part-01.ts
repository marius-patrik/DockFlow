import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import chatgptManifestYaml from '../../../../../.data/resourcepacks/chatgpt/profiles/profile.yaml';
import claudeManifestYaml from '../../../../../.data/resourcepacks/claude/profiles/profile.yaml';
import dockflowColorYaml from '../../../../../.data/resourcepacks/dockflow/profiles/color.yaml';
import dockflowContextMenuYaml from '../../../../../.data/resourcepacks/dockflow/profiles/context-menu.yaml';
import dockflowFileIconsYaml from '../../../../../.data/resourcepacks/dockflow/profiles/file-icons.yaml';
import dockflowKeybindingsYaml from '../../../../../.data/resourcepacks/dockflow/profiles/keybindings.yaml';
import dockflowLayoutYaml from '../../../../../.data/resourcepacks/dockflow/profiles/layout.yaml';
import dockflowManifestYaml from '../../../../../.data/resourcepacks/dockflow/profiles/profile.yaml';
import dockflowUiIconsYaml from '../../../../../.data/resourcepacks/dockflow/profiles/ui-icons.yaml';
import dockflowVideoYaml from '../../../../../.data/resourcepacks/dockflow/profiles/video.yaml';
import macosManifestYaml from '../../../../../.data/resourcepacks/macos/profiles/profile.yaml';
import vscodeManifestYaml from '../../../../../.data/resourcepacks/vscode/profiles/profile.yaml';
import windowsManifestYaml from '../../../../../.data/resourcepacks/windows/profiles/profile.yaml';
import windowsXpManifestYaml from '../../../../../.data/resourcepacks/windows-xp/profiles/profile.yaml';
import zedManifestYaml from '../../../../../.data/resourcepacks/zed/profiles/profile.yaml';

export const chatgptManifest = parseYaml(chatgptManifestYaml);
export const claudeManifest = parseYaml(claudeManifestYaml);
export const dockflowColor = parseYaml(dockflowColorYaml);
export const dockflowContextMenu = parseYaml(dockflowContextMenuYaml);
export const dockflowFileIcons = parseYaml(dockflowFileIconsYaml);
export const dockflowKeybindings = parseYaml(dockflowKeybindingsYaml);
export const dockflowLayout = parseYaml(dockflowLayoutYaml);
export const dockflowManifest = parseYaml(dockflowManifestYaml);
export const dockflowUiIcons = parseYaml(dockflowUiIconsYaml);
export const dockflowVideo = parseYaml(dockflowVideoYaml);
export const macosManifest = parseYaml(macosManifestYaml);
export const vscodeManifest = parseYaml(vscodeManifestYaml);
export const windowsManifest = parseYaml(windowsManifestYaml);
export const windowsXpManifest = parseYaml(windowsXpManifestYaml);
export const zedManifest = parseYaml(zedManifestYaml);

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
  /** Layout layers only (PLAN 27): explicit declarative root tree. */
  root?: unknown;
  /** Layout layers only: subtree replacements by node id over the parent. */
  patch?: Record<string, unknown> | undefined;
  /** Layout layers only: nodes kept out of the tree for restore. */
  detached?: unknown;
}

export interface ProfileManifest {
  id: string;
  label: string;
  /** Parent profile id: its layers stack first, this profile overrides. */
  extends?: string | undefined;
  description?: string | undefined;
  /** i18n key of the empty-workspace delight line this profile ships (UX §14). */
  eggKey?: string | undefined;
  /** Layer file names in stack order, e.g. ['layout','color',…]. */
  stack: ThemeLayerKind[];
}

/** One profile folder, in memory / in the settings record / in a zip. */
export interface ProfileFolder {
  manifest: ProfileManifest;
  layers: Partial<Record<ThemeLayerKind, ThemeLayerDoc>>;
  builtin?: boolean;
  /** Preserved .code-profile slots (snippets/tasks/extensions/globalState/extra). */
  codeProfile?: Record<string, unknown> | undefined;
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
 * See .agents/notes/plans/settings-per-profile.md.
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

export const folder = (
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
  { manifest: zedManifest as ProfileManifest, layers: {}, builtin: true },
];

export const builtinLayerLoaders: Record<
  string,
  () => Promise<Partial<Record<ThemeLayerKind, ThemeLayerDoc>>>
> = {
  vscode: async () => ({
    layout: parseYaml(
      (await import('../../../../../.data/resourcepacks/vscode/profiles/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../../../../.data/resourcepacks/vscode/profiles/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/vscode/profiles/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/vscode/profiles/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../../../../.data/resourcepacks/vscode/profiles/context-menu.yaml'))
        .default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../../../../.data/resourcepacks/vscode/profiles/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../../../../.data/resourcepacks/vscode/profiles/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  claude: async () => ({
    layout: parseYaml(
      (await import('../../../../../.data/resourcepacks/claude/profiles/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../../../../.data/resourcepacks/claude/profiles/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/claude/profiles/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/claude/profiles/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../../../../.data/resourcepacks/claude/profiles/context-menu.yaml'))
        .default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../../../../.data/resourcepacks/claude/profiles/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../../../../.data/resourcepacks/claude/profiles/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  chatgpt: async () => ({
    layout: parseYaml(
      (await import('../../../../../.data/resourcepacks/chatgpt/profiles/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../../../../.data/resourcepacks/chatgpt/profiles/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/chatgpt/profiles/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/chatgpt/profiles/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../../../../.data/resourcepacks/chatgpt/profiles/context-menu.yaml'))
        .default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../../../../.data/resourcepacks/chatgpt/profiles/keybindings.yaml'))
        .default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../../../../.data/resourcepacks/chatgpt/profiles/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  macos: async () => ({
    layout: parseYaml(
      (await import('../../../../../.data/resourcepacks/macos/profiles/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../../../../.data/resourcepacks/macos/profiles/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/macos/profiles/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/macos/profiles/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../../../../.data/resourcepacks/macos/profiles/context-menu.yaml')).default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../../../../.data/resourcepacks/macos/profiles/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../../../../.data/resourcepacks/macos/profiles/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  windows: async () => ({
    layout: parseYaml(
      (await import('../../../../../.data/resourcepacks/windows/profiles/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../../../../.data/resourcepacks/windows/profiles/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/windows/profiles/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/windows/profiles/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../../../../.data/resourcepacks/windows/profiles/context-menu.yaml'))
        .default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../../../../.data/resourcepacks/windows/profiles/keybindings.yaml'))
        .default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../../../../.data/resourcepacks/windows/profiles/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  'windows-xp': async () => ({
    layout: parseYaml(
      (await import('../../../../../.data/resourcepacks/windows-xp/profiles/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../../../../.data/resourcepacks/windows-xp/profiles/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/windows-xp/profiles/ui-icons.yaml'))
        .default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/windows-xp/profiles/file-icons.yaml'))
        .default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../../../../.data/resourcepacks/windows-xp/profiles/context-menu.yaml'))
        .default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../../../../.data/resourcepacks/windows-xp/profiles/keybindings.yaml'))
        .default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../../../../.data/resourcepacks/windows-xp/profiles/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
  zed: async () => ({
    layout: parseYaml(
      (await import('../../../../../.data/resourcepacks/zed/profiles/layout.yaml')).default,
    ) as ThemeLayerDoc,
    color: parseYaml(
      (await import('../../../../../.data/resourcepacks/zed/profiles/color.yaml')).default,
    ) as ThemeLayerDoc,
    'ui-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/zed/profiles/ui-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'file-icons': parseYaml(
      (await import('../../../../../.data/resourcepacks/zed/profiles/file-icons.yaml')).default,
    ) as ThemeLayerDoc,
    'context-menu': parseYaml(
      (await import('../../../../../.data/resourcepacks/zed/profiles/context-menu.yaml')).default,
    ) as ThemeLayerDoc,
    keybindings: parseYaml(
      (await import('../../../../../.data/resourcepacks/zed/profiles/keybindings.yaml')).default,
    ) as ThemeLayerDoc,
    video: parseYaml(
      (await import('../../../../../.data/resourcepacks/zed/profiles/video.yaml')).default,
    ) as ThemeLayerDoc,
  }),
};

export const builtinLoadPromises = new Map<string, Promise<boolean>>();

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

/**
 * Load every lazy built-in. Profile activation does this so a bucket
 * captured from another profile's look can be recognised and repaired
 * (repairPoisonedSnapshot) instead of restored.
 */
export async function ensureAllBuiltinProfiles(): Promise<boolean> {
  const results = await Promise.all(
    BUILTIN_PROFILES.map((profile) => ensureBuiltinProfile(profile.manifest.id)),
  );
  return results.some(Boolean);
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
 * cannot smuggle arbitrary settings (language, agent model, …).
 */
/** Video preference keys (settings.yaml "video" section) are theme-managed
 * so a profile's video.json layer can set them (parity §17). */
export const VIDEO_MANAGED_KEYS: string[] = Object.keys(SETTING_DEFAULTS).filter((key) =>
  key.startsWith('video.'),
);
