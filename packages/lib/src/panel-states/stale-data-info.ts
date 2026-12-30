/** Stale-data badge model (UX §3): offline or old data says how old it is. */
export interface StaleDataInfo {
  stale: boolean;
  ageSeconds: number;
  /** i18n key suffix: 'justNow' | 'minutesAgo' | 'hoursAgo' | 'offlineSince'. */
  labelKind: 'justNow' | 'minutesAgo' | 'hoursAgo' | 'offlineSince';
  count: number;
}

export function staleDataInfo(
  updatedAt: number | null | undefined,
  now: number,
  offline: boolean,
): StaleDataInfo {
  if (!updatedAt) {
    return { stale: offline, ageSeconds: 0, labelKind: 'offlineSince', count: 0 };
  }
  const ageSeconds = Math.max(0, Math.floor((now - updatedAt) / 1000));
  if (offline) {
    return {
      stale: true,
      ageSeconds,
      labelKind: 'offlineSince',
      count: Math.floor(ageSeconds / 60),
    };
  }
  if (ageSeconds < 60) return { stale: false, ageSeconds, labelKind: 'justNow', count: 0 };
  if (ageSeconds < 3600) {
    return {
      stale: ageSeconds >= 300,
      ageSeconds,
      labelKind: 'minutesAgo',
      count: Math.floor(ageSeconds / 60),
    };
  }
  return {
    stale: true,
    ageSeconds,
    labelKind: 'hoursAgo',
    count: Math.floor(ageSeconds / 3600),
  };
}
