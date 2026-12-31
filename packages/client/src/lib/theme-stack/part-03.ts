import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ImportedTheme } from '@dockflow/lib/theme-import/imported-theme';
import { isLightHex } from '@dockflow/lib/theme-import/is-light-hex';
import { parseItermColors } from '@dockflow/lib/theme-import/parse-iterm-colors';
import { parseWindowsTerminalScheme } from '@dockflow/lib/theme-import/parse-windows-terminal-scheme';
import { parseWindowsTheme } from '@dockflow/lib/theme-import/parse-windows-theme';
import { parseZedTheme } from '@dockflow/lib/theme-import/parse-zed-theme';
import { VSCODE_COLOR_MAP } from '@dockflow/lib/vscode-color-map';
import {
  normaliseVscodeThemePath,
  parseVscodeThemeJsonc,
  resolveVscodeThemeInclude,
  vscodeThemeIncludeTargets,
} from '@dockflow/lib/vscode-theme-include';
import { dockflowContextMenuDefaults, EMPTY_CONTEXT_MENU_CONFIG } from '@/lib/context-menu-config';
import { DEFAULT_PINNED_PANELS } from '@/lib/default-pinned-panels';
import { parseYaml } from '../parse-yaml';
import { stringifyYaml } from '../stringify-yaml';
import { allProfiles } from './all-profiles';
import { baseCoversResolved } from './base-covers-resolved';
import { expandedProfileStack } from './expanded-profile-stack';
import { findProfile } from './find-profile';
import { isRecord } from './is-record';
import { mergeLayerSettings } from './merge-layer-settings';
import { parseProfileFolder } from './parse-profile-folder';
import { parseProfileState } from './parse-profile-state';
import {
  dockflowLayout,
  type ProfileFolder,
  type ProfileSettingsSnapshot,
  type ProfileState,
  type StackLayerRef,
  THEME_LAYER_KINDS,
  type ThemeLayerDoc,
} from './part-01';
import { MANAGED, PROFILE_META_KEYS, SCHEMA_DEFAULTS, THEME_MANAGED_KEYS } from './part-02';
import { resolveStack } from './resolve-stack';
import { sameValue } from './same-value';
import { settingsBucketId } from './settings-bucket-id';
import { userOverrides } from './user-overrides';

/**
 * Stock defaults for non-schema extras, applied on a profile switch
 * before the stack and the target snapshot, so a key the target
 * profile never set cannot leak in from the outgoing profile. The
 * shell layout default is the Dockflow profile's own layout: the
 * Dockflow profile is the defaults, so its diff is empty.
 */
export const PROFILE_EXTRA_DEFAULTS: Record<string, unknown> = {
  'general.pinnedPanels': [...DEFAULT_PINNED_PANELS],
  'general.shellLayout': (dockflowLayout as ThemeLayerDoc).settings['general.shellLayout'],
  // No stock tree: a profile without one derives it from its layer
  // settings; null clears the outgoing profile's tree on switch.
  'general.declarativeLayout': null,
  // The Dockflow profile is the defaults: its context-menu layer is
  // the registry derivation, so the stock default is that same config
  // (other profiles' layers merge over it per field).
  'general.contextMenu': dockflowContextMenuDefaults(),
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
export function resetBaseKeys(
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
  resolved?: Record<string, unknown>,
): ProfileSettingsSnapshot {
  const snapshot: ProfileSettingsSnapshot = {};
  for (const [key, value] of Object.entries(values)) {
    if (PROFILE_META_KEYS.has(key) || value === undefined) continue;
    // Unproven managed keys (incomplete base) stay out of the
    // bucket: capturing them would store a previous profile's look
    // as this profile's own tweaks and restore it on every return.
    // See userOverrides.
    if (resolved && MANAGED.has(key) && !(key in base) && !baseCoversResolved(base, resolved)) {
      continue;
    }
    const baseline = MANAGED.has(key) && key in base ? base[key] : SCHEMA_DEFAULTS[key];
    if (key in SCHEMA_DEFAULTS && sameValue(value, baseline)) continue;
    snapshot[key] = value;
  }
  return snapshot;
}

/**
 * Repair a bucket captured from another profile's live look.
 *
 * Buckets written before the incomplete-base guard (or by a capture
 * whose base did not cover the stack) can hold a previous profile's
 * resolved values as this profile's "tweaks": restoring them renders
 * the wrong profile forever, and re-capturing perpetuates them. The
 * signature is unmistakable — most managed keys in the bucket exactly
 * equal one other profile's resolved stack while differing from this
 * profile's own. A handful of coincidental matches is a user tweak
 * and stays; a bucket that is mostly another profile verbatim is a
 * leftover capture, so its managed keys drop (the profile renders as
 * itself) and its non-managed preferences stay. Detection needs the
 * other profiles' layers loaded; activation preloads every built-in.
 */
export function repairPoisonedSnapshot(
  state: ProfileState,
  profileId: string | null,
  snapshot: ProfileSettingsSnapshot,
): ProfileSettingsSnapshot {
  if (!profileId || !findProfile(state, profileId)) return snapshot;
  const managedKeys = Object.keys(snapshot).filter((key) => MANAGED.has(key));
  if (managedKeys.length < 10) return snapshot;
  const own = resolveStack({ ...state, stack: expandedProfileStack(state, profileId) });
  const ownValue = (key: string): unknown =>
    key in own
      ? own[key]
      : key in PROFILE_EXTRA_DEFAULTS
        ? PROFILE_EXTRA_DEFAULTS[key]
        : SCHEMA_DEFAULTS[key];
  for (const other of allProfiles(state)) {
    if (other.manifest.id === profileId) continue;
    if (other.builtin && Object.keys(other.layers).length === 0) continue;
    const resolved = resolveStack({
      ...state,
      stack: expandedProfileStack(state, other.manifest.id),
    });
    const matches = managedKeys.filter(
      (key) =>
        key in resolved &&
        sameValue(snapshot[key], resolved[key]) &&
        !sameValue(snapshot[key], ownValue(key)),
    );
    if (matches.length >= 10 && matches.length * 2 >= managedKeys.length) {
      return Object.fromEntries(Object.entries(snapshot).filter(([key]) => !MANAGED.has(key)));
    }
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
  if (!baseCoversResolved(state.base, resolved)) {
    // Incomplete base: managed keys outside it may be a previous
    // profile's leftovers, so they reset to defaults before the
    // stack and the proven overrides apply (see userOverrides).
    const unproven: Record<string, unknown> = {};
    for (const key of THEME_MANAGED_KEYS) {
      if (!(key in state.base)) unproven[key] = true;
    }
    resetBaseKeys(effective, unproven);
  }
  mergeLayerSettings(effective, resolved);
  // Poisoned live look (a bucket captured from another profile and
  // restored before the repair existed): the diff vs base is mostly
  // that profile verbatim, so it is not user tweaks — the active
  // profile renders as itself on load, no switch needed.
  const liveSnapshot = snapshotProfileSettings(values, state.base, resolved);
  if (repairPoisonedSnapshot(state, state.activeProfileId, liveSnapshot) !== liveSnapshot) {
    const unproven: Record<string, unknown> = {};
    for (const key of THEME_MANAGED_KEYS) unproven[key] = true;
    resetBaseKeys(effective, unproven, resolved);
    mergeLayerSettings(effective, resolved);
    return effective;
  }
  mergeLayerSettings(effective, userOverrides(values, state.base, resolved));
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
 * incoming bucket's snapshot. See .agents/plans/settings-per-profile.md.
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
    // Live values captured from another profile (poisoned bucket
    // restored earlier) are not tweaks: the profile renders as
    // itself and the stored bucket is repaired in the same patch.
    const liveSnapshot = snapshotProfileSettings(values, state.base, resolveStack(state));
    const repairedLive = repairPoisonedSnapshot(state, activeProfileId, liveSnapshot);
    if (repairedLive === liveSnapshot) {
      mergeLayerSettings(patch, userOverrides(values, state.base, resolveStack(state)));
      patch['appearance.profileState'] = { ...nextState, base: resolved };
    } else {
      const unproven: Record<string, unknown> = {};
      for (const key of THEME_MANAGED_KEYS) unproven[key] = true;
      resetBaseKeys(patch, unproven, resolved);
      mergeLayerSettings(patch, resolved);
      patch['appearance.profileState'] = {
        ...nextState,
        base: resolved,
        settingsByProfile: {
          ...state.settingsByProfile,
          [settingsBucketId(activeProfileId)]: repairedLive,
        },
      };
    }
    return patch;
  }
  const settingsByProfile = {
    ...state.settingsByProfile,
    // Capture is repaired too: leaving a poisoned live look must not
    // store it back into the outgoing bucket.
    [settingsBucketId(state.activeProfileId)]: repairPoisonedSnapshot(
      state,
      state.activeProfileId,
      snapshotProfileSettings(values, state.base, resolveStack(state)),
    ),
  };
  const storedTarget = settingsByProfile[settingsBucketId(activeProfileId)];
  const target = storedTarget
    ? repairPoisonedSnapshot(state, activeProfileId, storedTarget)
    : storedTarget;
  if (target && target !== storedTarget) {
    settingsByProfile[settingsBucketId(activeProfileId)] = target;
  }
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
    } catch (error) {
      ignoreCaughtError(
        'parse imported profile file',
        error,
        'an unparseable imported theme file contributes no profile layer',
      );
      return null;
    }
  };
  // Foreign theme files import as colour-only profiles, recognised by
  // content (.agents/plans/styling-theme-import.md): VS Code colour theme
  // JSON, Zed theme family JSON, Windows Terminal scheme JSON, Windows
  // `.theme` INI, iTerm2 `.itermcolors` plist.
  const manifest = parse('profile');
  if (!manifest) {
    // A file another theme `include`s is a base, not an entry: the
    // including child imports (merged over the base) whichever
    // order the bundle lists them in.
    const includeTargets = vscodeThemeIncludeTargets(files);
    for (const [name, text] of Object.entries(files)) {
      try {
        // Theme documents are JSONC; the other JSON formats accept
        // the same tolerant parse.
        const doc: unknown = parseVscodeThemeJsonc(text);
        if (doc === null) throw new Error('not JSONC');
        const normalised = normaliseVscodeThemePath(name);
        if (
          isRecord(doc) &&
          (isRecord(doc.colors) || typeof doc.include === 'string') &&
          !(normalised && includeTargets.has(normalised))
        ) {
          const resolved = resolveVscodeThemeInclude(name, files).doc;
          const vscode = resolved ? vscodeThemeProfile(resolved) : null;
          // A colours document with no mapped vars must not block a
          // recognisable theme in another file of the same import.
          if (vscode) return vscode;
        }
        const zed = parseZedTheme(doc);
        if (zed) return importedThemeProfile(zed);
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
