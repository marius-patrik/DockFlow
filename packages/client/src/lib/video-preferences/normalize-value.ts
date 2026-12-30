import type { VideoPreferenceDefinition, VideoPreferenceValue } from './video-preference-catalogue';

export function normalizeValue(
  definition: VideoPreferenceDefinition,
  raw: unknown,
): VideoPreferenceValue {
  if (definition.type === 'boolean') return typeof raw === 'boolean' ? raw : definition.default;
  if (definition.type === 'number') {
    const value = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(value)) return definition.default;
    const clamped = Math.min(definition.max ?? value, Math.max(definition.min ?? value, value));
    const step = definition.step ?? 1;
    return Math.round(clamped / step) * step;
  }
  if (definition.type === 'select') {
    return definition.options?.some((option) => option.value === raw)
      ? (raw as string)
      : definition.default;
  }
  return typeof raw === 'string' ? raw.slice(0, 512) : definition.default;
}
