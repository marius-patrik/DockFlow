import { baseCoversResolved } from './base-covers-resolved';
import { isRecord } from './is-record';
import { parseKeybindingOverrides } from './parse-keybinding-overrides';
import { parseKeybindingWhenClauses } from './parse-keybinding-when-clauses';
import { SCHEMA_DEFAULTS, THEME_MANAGED_KEYS } from './part-02';
import { sameValue } from './same-value';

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
