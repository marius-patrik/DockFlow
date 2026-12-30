/**
 * Layer diff (styling §W, .agents/requirements/styling-layer-diff.md): what a
 * stack of theme layers changes versus the defaults. Layers arrive in
 * stack order; later layers override earlier per key, and merged keys
 * (theme vars, icon mappings, context menu) diff per subkey exactly as
 * resolution merges them. Pure — no profile identity is consulted.
 */

export interface ProfileDiffLayer {
  profileId: string;
  kind: string;
  label: string;
  settings: Record<string, unknown>;
}

export interface ProfileDiffContribution {
  profileId: string;
  kind: string;
  label: string;
  value: unknown;
}

export interface ProfileDiffEntry {
  /** Setting key, or `key.subkey` for merged keys. */
  key: string;
  /** The setting key the entry belongs to (grouping / labels). */
  settingKey: string;
  defaultValue: unknown;
  value: unknown;
  /** Every layer that set this key, in stack order; last one wins. */
  contributions: ProfileDiffContribution[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((entry, index) => sameValue(entry, b[index]))
    );
  }
  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => key in b && sameValue(a[key], b[key]))
    );
  }
  return false;
}

/** Flatten one setting value into diffable (sub)keys. */
function flattenSetting(key: string, value: unknown): [string, unknown][] {
  if (key === 'appearance.themeVars' && isRecord(value)) {
    const flat: [string, unknown][] = [];
    for (const mode of ['dark', 'light'] as const) {
      if (!isRecord(value[mode])) continue;
      for (const [name, varValue] of Object.entries(value[mode])) {
        flat.push([`${key}.${mode}.${name}`, varValue]);
      }
    }
    if (typeof value.preset === 'string') flat.push([`${key}.preset`, value.preset]);
    return flat;
  }
  if (
    (key === 'appearance.panelIconMappings' ||
      key === 'appearance.fileIconMappings' ||
      key === 'keybindings.overrides' ||
      key === 'keybindings.whenClauses') &&
    isRecord(value)
  ) {
    return Object.entries(value).map(([target, mapping]) => [`${key}.${target}`, mapping]);
  }
  if (key === 'general.contextMenu' && isRecord(value)) {
    const flat: [string, unknown][] = [];
    if (isRecord(value.targets)) {
      for (const [target, config] of Object.entries(value.targets)) {
        flat.push([`${key}.targets.${target}`, config]);
      }
    }
    // An empty array is a real layer value (clears inherited actions),
    // so it diffs too; it drops out only when it equals the default.
    if (Array.isArray(value.customActions)) {
      flat.push([`${key}.customActions`, value.customActions]);
    }
    return flat;
  }
  // Merged keys with a non-record value overwrite wholesale in
  // resolution, so they diff as the whole key, not as nothing.
  return [[key, value]];
}

/**
 * The default for a (sub)key, read from the defaults record the same
 * way resolution merges: theme vars per mode per variable, mappings /
 * overrides per entry, context menu per target. A layer restating a
 * default subkey is not a diff.
 */
function defaultFor(key: string, settingKey: string, defaults: Record<string, unknown>): unknown {
  if (key === settingKey) return defaults[settingKey];
  const base = defaults[settingKey];
  if (!isRecord(base)) return undefined;
  const sub = key.slice(settingKey.length + 1);
  if (settingKey === 'appearance.themeVars') {
    if (sub === 'preset') return base.preset;
    const dot = sub.indexOf('.');
    const mode = sub.slice(0, dot);
    const name = sub.slice(dot + 1);
    const modeVars = base[mode];
    return isRecord(modeVars) ? modeVars[name] : undefined;
  }
  if (settingKey === 'general.contextMenu') {
    if (sub === 'customActions') return base.customActions;
    if (sub.startsWith('targets.')) {
      return isRecord(base.targets) ? base.targets[sub.slice('targets.'.length)] : undefined;
    }
    return undefined;
  }
  return base[sub];
}

export function buildProfileDiff(
  layers: ProfileDiffLayer[],
  defaults: Record<string, unknown>,
): ProfileDiffEntry[] {
  const byKey = new Map<string, ProfileDiffEntry>();
  for (const layer of layers) {
    for (const [settingKey, raw] of Object.entries(layer.settings)) {
      if (raw === undefined) continue;
      for (const [key, value] of flattenSetting(settingKey, raw)) {
        const existing = byKey.get(key);
        const contribution: ProfileDiffContribution = {
          profileId: layer.profileId,
          kind: layer.kind,
          label: layer.label,
          value,
        };
        if (existing) {
          existing.value = value;
          existing.contributions.push(contribution);
        } else {
          byKey.set(key, {
            key,
            settingKey,
            defaultValue: defaultFor(key, settingKey, defaults),
            value,
            contributions: [contribution],
          });
        }
      }
    }
  }
  return [...byKey.values()]
    .filter((entry) => !sameValue(entry.value, entry.defaultValue))
    .sort((a, b) => a.key.localeCompare(b.key));
}
