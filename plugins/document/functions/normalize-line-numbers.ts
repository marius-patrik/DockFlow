import type { LineNumberSettings } from '@dockflow/lib/document-types';
import { DEFAULT_LINE_NUMBERS } from './layout';
import { clamp } from './layout-clamp';

export function normalizeLineNumbers(value: unknown): LineNumberSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<LineNumberSettings>;
  const modes = ['none', 'continuous', 'restart-page', 'restart-section'] as const;
  return {
    mode: modes.includes(raw.mode as (typeof modes)[number])
      ? (raw.mode as LineNumberSettings['mode'])
      : 'none',
    startAt: Math.round(clamp(raw.startAt, 1, 0, 9999)),
    countBy: Math.round(clamp(raw.countBy, 1, 1, 100)),
    distanceCm: clamp(raw.distanceCm, DEFAULT_LINE_NUMBERS.distanceCm, 0, 5),
  };
}
