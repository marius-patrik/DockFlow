import type { ViaType } from './routing-types';

/**
 * Layer span for a via type against the copper stack. Through spans the
 * whole stack; blind starts/ends on an outer layer; buried stays inner;
 * microvia joins adjacent layers and needs a laser-drill size.
 */
export function viaSpan(
  type: ViaType,
  fromLayer: string,
  toLayer: string,
  copperLayers: string[],
): { layers: [string, string]; valid: boolean; reason?: string } {
  const from = copperLayers.indexOf(fromLayer);
  const to = copperLayers.indexOf(toLayer);
  if (from < 0 || to < 0 || from === to)
    return { layers: [fromLayer, toLayer], valid: false, reason: 'Via needs two copper layers' };
  const outer = (index: number) => index === 0 || index === copperLayers.length - 1;
  if (type === 'through' && !(outer(from) && outer(to)))
    return { layers: [fromLayer, toLayer], valid: false, reason: 'Through via spans outer layers' };
  if (type === 'blind' && outer(from) === outer(to))
    return {
      layers: [fromLayer, toLayer],
      valid: false,
      reason: 'Blind via joins an outer layer to an inner layer',
    };
  if (type === 'buried' && (outer(from) || outer(to)))
    return {
      layers: [fromLayer, toLayer],
      valid: false,
      reason: 'Buried via joins two inner layers',
    };
  if (type === 'microvia' && Math.abs(from - to) !== 1)
    return {
      layers: [fromLayer, toLayer],
      valid: false,
      reason: 'Microvia joins adjacent layers only',
    };
  return { layers: [fromLayer, toLayer], valid: true };
}
