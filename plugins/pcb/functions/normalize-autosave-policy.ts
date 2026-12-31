import {
  type AutosavePolicy,
  DEFAULT_AUTOSAVE_POLICY,
  type ProjectDocumentKind,
} from './project-lifecycle';

export function normalizeAutosavePolicy(raw: unknown): AutosavePolicy {
  const record =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const intervals =
    typeof record.intervalMinutes === 'object' &&
    record.intervalMinutes !== null &&
    !Array.isArray(record.intervalMinutes)
      ? (record.intervalMinutes as Record<string, unknown>)
      : {};
  const clean: AutosavePolicy['intervalMinutes'] = { ...DEFAULT_AUTOSAVE_POLICY.intervalMinutes };
  for (const [key, value] of Object.entries(intervals)) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      clean[key as ProjectDocumentKind] = Math.min(120, Math.max(1, Math.round(value)));
    }
  }
  return {
    enabled: record.enabled !== false && DEFAULT_AUTOSAVE_POLICY.enabled,
    intervalMinutes: clean,
  };
}
