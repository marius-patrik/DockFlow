import { EMPTY_FEATURE_TIP_STATE, FEATURE_TIPS, type FeatureTipState } from './feature-tip';

const KNOWN_IDS = new Set(FEATURE_TIPS.map((tip) => tip.id));
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Junk-tolerant parse of the persisted rotation state. */
export function parseFeatureTipState(raw: string | null): FeatureTipState {
  if (!raw) return { ...EMPTY_FEATURE_TIP_STATE, dismissed: [] };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_FEATURE_TIP_STATE, dismissed: [] };
    const record = parsed as Record<string, unknown>;
    const dismissed = Array.isArray(record.dismissed)
      ? [
          ...new Set(
            record.dismissed.filter(
              (id): id is string => typeof id === 'string' && KNOWN_IDS.has(id),
            ),
          ),
        ]
      : [];
    return {
      dismissed,
      lastShownDay:
        typeof record.lastShownDay === 'string' && DAY_PATTERN.test(record.lastShownDay)
          ? record.lastShownDay
          : null,
      lastShownId:
        typeof record.lastShownId === 'string' && KNOWN_IDS.has(record.lastShownId)
          ? record.lastShownId
          : null,
      optedOut: record.optedOut === true,
    };
  } catch {
    return { ...EMPTY_FEATURE_TIP_STATE, dismissed: [] };
  }
}
