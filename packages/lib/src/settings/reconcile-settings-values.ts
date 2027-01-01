import { ignoreCaughtError } from '../caught-error/ignore-caught-error';
import { canonicalJson } from '../save-queue/canonical-json';
import type { SettingsValues } from '../settings-values';

/**
 * Reuse the previous record's value identity for every key whose value
 * is unchanged (JSON-equal), and report whether the whole record is
 * unchanged. Settings values are JSON data (localStorage / Postgres
 * record), so JSON equality is the value equality that matters.
 *
 * Why: applySettings rebuilds the merged record on every call —
 * mergeWithDefaults re-migrates pinned panels into a fresh array and
 * re-seeds the profile bucket into a fresh profileState object — so
 * re-applying the same settings (mount + account effects, async
 * profile-layer re-apply, server sync apply in a second context)
 * churned object identities and notified every subscriber even though
 * nothing changed. Components keying effects on those object values
 * (profileState, pinnedPanels, shellLayout) then re-ran setState
 * effects on each apply, which is how a sync apply in a restored
 * many-panel layout could cascade into React's maximum update depth.
 * Identity-stable values make an unchanged apply a true no-op.
 */
export function reconcileSettingsValues(
  previous: SettingsValues,
  next: SettingsValues,
): { values: SettingsValues; unchanged: boolean } {
  const values: SettingsValues = { ...next };
  let unchanged = Object.keys(previous).length === Object.keys(next).length;
  for (const key of Object.keys(next)) {
    if (!(key in previous)) {
      unchanged = false;
      continue;
    }
    if (Object.is(previous[key], next[key])) continue;
    if (jsonEqual(previous[key], next[key])) {
      values[key] = previous[key];
    } else {
      unchanged = false;
    }
  }
  return { values, unchanged };
}

function jsonEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false;
  try {
    return canonicalJson(a) === canonicalJson(b);
  } catch (error) {
    ignoreCaughtError(
      'compare settings values as canonical JSON',
      error,
      'a non-JSON value (circular structure, BigInt) is never JSON-equal, so it counts as changed and the fresh value wins',
    );
    return false;
  }
}
