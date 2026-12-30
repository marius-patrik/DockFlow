import type { HyphenationSettings } from '@dockflow/lib/document-types';
import { DEFAULT_HYPHENATION } from './layout';
import { clamp } from './layout-clamp';

export function normalizeHyphenation(value: unknown): HyphenationSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<HyphenationSettings>;
  const modes = ['none', 'automatic', 'manual'] as const;
  return {
    mode: modes.includes(raw.mode as (typeof modes)[number])
      ? (raw.mode as HyphenationSettings['mode'])
      : 'none',
    zoneCm: clamp(raw.zoneCm, DEFAULT_HYPHENATION.zoneCm, 0, 5),
    limitConsecutive: Math.round(clamp(raw.limitConsecutive, 0, 0, 99)),
    hyphenateCaps: raw.hyphenateCaps !== false,
  };
}
