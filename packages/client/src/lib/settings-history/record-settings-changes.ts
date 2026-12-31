import { isInternalSettingKey } from './is-internal-setting-key';
import { isSecretSettingKey } from './is-secret-setting-key';
import { resolveWinningLayer } from './resolve-winning-layer';
import { SETTINGS_HISTORY_CAP, type SettingsChange } from './settings-history-types';

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Diff two settings snapshots into history entries, newest first.
 * Consecutive edits of the same key coalesce into one entry keeping the
 * original `before`, so dragging a slider is one revertable change.
 * Secret-looking keys are never recorded.
 */
export function recordSettingsChanges(
  history: readonly SettingsChange[],
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  at: string,
  source: SettingsChange['source'],
  context: { defaults: Record<string, unknown>; profileBase: Record<string, unknown> } = {
    defaults: {},
    profileBase: {},
  },
): SettingsChange[] {
  const changed = Object.keys(after).filter(
    (key) =>
      !isSecretSettingKey(key) && !isInternalSettingKey(key) && !sameValue(before[key], after[key]),
  );
  if (changed.length === 0) return [...history];
  let next = [...history];
  for (const key of changed) {
    const head = next[0];
    const layer = resolveWinningLayer(key, after[key], context);
    if (head && head.key === key && head.source === source && sameValue(head.after, before[key])) {
      next = [{ ...head, after: after[key], at, layer }, ...next.slice(1)];
    } else {
      next = [{ key, before: before[key], after: after[key], at, source, layer }, ...next];
    }
  }
  return next.slice(0, SETTINGS_HISTORY_CAP);
}
