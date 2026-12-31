import type { LayerPair } from './board-canvas';

/** Normalise a pair against available copper layers, junk-tolerant. */
export function normalizeLayerPair(raw: unknown, layers: string[]): LayerPair {
  const obj = (raw ?? {}) as Partial<LayerPair>;
  const primary =
    typeof obj.primary === 'string' && layers.includes(obj.primary)
      ? obj.primary
      : (layers[0] ?? 'F.Cu');
  const secondary =
    typeof obj.secondary === 'string' && layers.includes(obj.secondary) && obj.secondary !== primary
      ? obj.secondary
      : (layers.find((layer) => layer !== primary) ?? primary);
  return { primary, secondary };
}
