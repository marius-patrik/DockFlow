import type { ShadowLayer } from './types';

function px(value: number): string {
  return value === 0 ? '0' : `${value}px`;
}

/** Serialise shadow layers; empty list is `none`, spread omitted at 0. */
export function serializeShadow(layers: ShadowLayer[]): string {
  if (layers.length === 0) return 'none';
  return layers
    .map((layer) => {
      const parts = [
        ...(layer.inset ? ['inset'] : []),
        px(layer.x),
        px(layer.y),
        px(layer.blur),
        ...(layer.spread !== 0 ? [px(layer.spread)] : []),
        ...(layer.color ? [layer.color] : []),
      ];
      return parts.join(' ');
    })
    .join(', ');
}
