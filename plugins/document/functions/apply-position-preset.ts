import { type ObjectArrange, POSITION_PRESETS } from './arrange';
import { normalizeObjectArrange } from './normalize-object-arrange';

export function applyPositionPreset(arrange: ObjectArrange, presetId: string): ObjectArrange {
  const preset = POSITION_PRESETS.find((entry) => entry.id === presetId);
  if (!preset) return normalizeObjectArrange(arrange);
  return normalizeObjectArrange({
    ...arrange,
    wrap: preset.wrap,
    horizontal: { relativeTo: 'margin', align: preset.horizontal, offsetCm: 0 },
    vertical: { relativeTo: 'margin', align: preset.vertical, offsetCm: 0 },
  });
}
