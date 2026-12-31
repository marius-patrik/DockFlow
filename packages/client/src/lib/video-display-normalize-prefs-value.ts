import { normalizeDisplay } from './normalize-display';
import { normalizeEffects } from './normalize-effects';
import {
  DEFAULT_DISPLAY_PREFS_VALUE,
  DEINTERLACE_MODES,
  type DeinterlaceMode,
  type DisplayPrefsValue,
} from './video-display';

export function normalizePrefsValue(
  value: Partial<DisplayPrefsValue> | undefined,
): DisplayPrefsValue {
  return {
    display: normalizeDisplay(value?.display),
    effects: normalizeEffects(value?.effects),
    adjustments: { ...DEFAULT_DISPLAY_PREFS_VALUE.adjustments, ...(value?.adjustments ?? {}) },
    deinterlace: DEINTERLACE_MODES.includes(value?.deinterlace as DeinterlaceMode)
      ? (value?.deinterlace as DeinterlaceMode)
      : 'off',
  };
}
